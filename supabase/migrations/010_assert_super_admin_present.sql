-- =============================================================================
-- JASpay — Migration 010
-- Garde différée : au moins un super_admin doit toujours exister
-- =============================================================================
--
-- PROBLÈME RÉSOLU (défaut D1 de la revue du 2026-12-02)
--
-- La migration 009 protège l'invariant « il reste au moins un super_admin »
-- UNIQUEMENT à l'intérieur de revoke_user_role_atomic(). Or user_roles est
-- accessible par d'autres chemins d'écriture :
--
--   1. revoke_user_role_atomic()                -> DELETE   (protégé, verrou)
--   2. DELETE /api/admin/users/:id de l'Edge    -> auth.admin.deleteUser(),
--      qui supprime la ligne auth.users, ce qui CASCADE sur
--      user_roles.user_id et sur profiles.id. Aucun contrôle : la plateforme
--      peut se retrouver avec ZÉRO super_admin, sans trace d'audit.
--   3. trigger grant_whitelisted_admin_role()   -> INSERT (whitelist)
--   4. POST /api/admin/users/:id/roles (Edge)   -> INSERT
--
-- Ce fichier ferme le trou au niveau de la BASE, donc pour tous les chemins
-- présents et futurs, y compris les suppressions en cascade.
--
-- POURQUOI UN CONSTRAINT TRIGGER DIFFÉRÉ
--
--   DEFERRABLE INITIALLY DEFERRED : le contrôle a lieu au COMMIT, sur l'état
--   consolidé de la transaction. C'est indispensable pour ne pas interdire des
--   séquences légitimes qui passent transitoirement par zéro super_admin,
--   par exemple « révoquer l'ancien puis promouvoir le nouveau » dans une même
--   transaction.
--
--   FOR EACH ROW AFTER : couvre le DELETE explicite ET la suppression en
--   cascade depuis auth.users (qui est le chemin réellement dangereux).
--
-- PORTÉE
--
--   Ce trigger ne fait qu'ajouter une contrainte. Il ne modifie ni la
--   migration 009, ni le contrat de revoke_user_role_atomic(), ni aucune
--   donnée existante. Il est idempotent (CREATE OR REPLACE + DROP IF EXISTS).
--
-- RETOUR
--
--   En cas de violation, ERRCODE 23514 (check_violation) avec un message
--   commençant par LAST_SUPER_ADMIN, exploitable par l'Edge Function.
-- =============================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Fonction de contrôle
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.assert_super_admin_present()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_count integer;
BEGIN
  SELECT count(*) INTO v_count
  FROM public.user_roles
  WHERE role = 'super_admin';

  IF v_count < 1 THEN
    RAISE EXCEPTION
      'LAST_SUPER_ADMIN: la plateforme doit conserver au moins un super administrateur'
      USING ERRCODE = '23514',
            HINT = 'Promouvoir un autre compte en super_admin avant de retirer le dernier.';
  END IF;

  -- Trigger AFTER : la valeur de retour est ignorée.
  RETURN NULL;
END;
$function$;

-- La fonction ne doit être appelable par personne en direct : elle n'est
-- destinée qu'au trigger, qui s'exécute avec les droits de son propriétaire.
REVOKE ALL ON FUNCTION public.assert_super_admin_present() FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Trigger différé
-- ---------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_assert_super_admin_present ON public.user_roles;

CREATE CONSTRAINT TRIGGER trg_assert_super_admin_present
  AFTER INSERT OR UPDATE OR DELETE ON public.user_roles
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION public.assert_super_admin_present();

-- ---------------------------------------------------------------------------
-- 3. Journalisation de l'attribution par la whitelist (défaut D2)
-- ---------------------------------------------------------------------------
--
-- grant_whitelisted_admin_role() insère un super_admin en silence : aucune
-- ligne dans admin_actions, aucun assigned_by. On ne peut pas empêcher cette
-- attribution (c'est le mécanisme d'amorçage prévu), mais elle doit LAISSER
-- UNE TRACE. Le trigger ci-dessous journalise tout INSERT de super_admin qui
-- n'a pas été décidé par un humain, c'est-à-dire dont assigned_by IS NULL.
--
-- Le déclencheur reste borné : il n'écrit qu'une ligne d'audit, ne bloque
-- rien, et ne s'applique qu'aux INSERT de role = 'super_admin'.
--
-- IMPORTANT — pourquoi admin_actions.admin_user_id devient nullable :
--
--   admin_actions.admin_user_id est NOT NULL et porte une clé étrangère
--   ON DELETE RESTRICT vers auth.users. Une attribution automatique n'a
--   AUCUN acteur humain. Si on la rattachait artificiellement à la cible,
--   la clé RESTRICT rendrait ce compte indélébile — régression majeure,
--   constatée en test : la suppression d'un super_admin échouait sur
--   admin_actions_admin_user_id_fkey.
--
--   Rendre la colonne nullable est un ÉLARGISSEMENT : aucune ligne existante
--   n'est touchée, aucune requête ne casse, et une ligne à acteur NULL ne
--   bloque plus la suppression de qui que ce soit. C'est aussi la
--   modélisation juste : une action système n'a pas d'administrateur.
ALTER TABLE public.admin_actions ALTER COLUMN admin_user_id DROP NOT NULL;

CREATE OR REPLACE FUNCTION public.audit_automatic_super_admin_grant()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF NEW.role = 'super_admin' AND NEW.assigned_by IS NULL THEN
    INSERT INTO public.admin_actions (
      admin_user_id, action_type, target_user_id,
      target_entity_type, target_entity_id, details
    )
    VALUES (
      -- Acteur système : aucune personne n'a décidé cette attribution.
      -- Voir le commentaire ci-dessus sur le passage de la colonne en nullable.
      NULL,
      'assign_role_automatic',
      NEW.user_id,
      'user_roles',
      NEW.id,
      jsonb_build_object(
        'role', NEW.role,
        'source', 'whitelist_trigger',
        'automatic', true,
        'assigned_by', NEW.assigned_by
      )
    );
  END IF;

  RETURN NULL;
END;
$function$;

REVOKE ALL ON FUNCTION public.audit_automatic_super_admin_grant() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_audit_automatic_super_admin_grant ON public.user_roles;

-- Trigger AFTER indépendant, non différé : la trace est écrite dans la même
-- transaction que l'attribution, sans bloquer la contrainte différée.
CREATE TRIGGER trg_audit_automatic_super_admin_grant
  AFTER INSERT ON public.user_roles
  FOR EACH ROW
  EXECUTE FUNCTION public.audit_automatic_super_admin_grant();

COMMIT;
