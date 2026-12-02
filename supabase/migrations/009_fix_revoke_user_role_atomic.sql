-- =============================================================================
-- JASpay — Migration 009 : réparation de la révocation des rôles
-- Date : 2026-11-30
--
-- CONTEXTE
--   La migration 005 définissait une version complète de
--   revoke_user_role_atomic(), mais la version réellement déployée en base est
--   un no-op de trois lignes :
--
--       v_auth_uid := auth.uid();
--       IF v_auth_uid IS NOT NULL AND v_auth_uid != p_revoked_by THEN
--         RETURN QUERY SELECT false, 'IDENTITY_MISMATCH', '...';
--       END IF;
--       RETURN QUERY SELECT true, NULL, NULL;
--
--   Conséquence : l'Edge Function jaspay-admin-users affichait « rôle révoqué »
--   et renvoyait HTTP 200 alors qu'AUCUNE ligne de public.user_roles n'était
--   supprimée. Aucune trace n'était écrite dans public.admin_actions et aucune
--   session administrative n'était fermée.
--
-- CE QUE FAIT CETTE MIGRATION
--   Remplace le corps de la fonction par une version qui :
--     1. refuse un rôle absent de la liste blanche serveur (INVALID_ROLE) ;
--     2. sérialise les révocations (pg_advisory_xact_lock + FOR UPDATE) ;
--     3. revérifie EN BASE les droits de l'appelant après acquisition du
--        verrou (aucun rôle fourni par le frontend n'est accepté) ;
--     4. refuse qu'un administrateur non super_admin touche à un super_admin
--        (CANNOT_REVOKE_SUPER_ADMIN) et lui refuse le retrait des rôles
--        élevés 'admin' et 'super_admin' (INSUFFICIENT_ROLE) : seuls les
--        super_admin retirent ces deux rôles. Un admin ne retire que
--        'agent', 'moderator' et 'user' ;
--     5. refuse la suppression du dernier super_admin (LAST_SUPER_ADMIN) ;
--     6. refuse l'auto-révocation du rôle super_admin
--        (SELF_REVOKE_SUPER_ADMIN) ;
--     7. renvoie ROLE_NOT_FOUND si le rôle n'existe pas ;
--     8. supprime réellement la ligne de user_roles ;
--     9. révoque les sessions administratives de la cible si elle perd ses
--        droits élevés (admin / super_admin) ;
--    10. journalise l'opération dans admin_actions (sans aucun secret).
--
--   CREATE OR REPLACE conserve l'oid et donc l'ACL existante : la fonction
--   reste exécutable par service_role uniquement. Les REVOKE/GRANT en fin de
--   fichier sont idempotents et servent de garde-fou si l'ACL avait été
--   modifiée entre-temps.
--
--   La signature (3 paramètres, RETURNS TABLE à 3 colonnes) est INCHANGÉE :
--   aucune fonction dépendante n'est invalidée, aucun code appelant ne doit
--   être adapté côté SQL.
--
--   Aucune autre fonction n'est modifiée. Aucune politique RLS n'est touchée.
--   Aucune donnée existante n'est supprimée par la migration elle-même.
--
-- ROLLBACK
--   rollback-009-revoke_user_role_atomic.sql (conservé hors dépôt).
--
-- TOUT EN UNE TRANSACTION : si une instruction échoue, rien n'est appliqué.
-- =============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.revoke_user_role_atomic(
  p_target_user_id UUID,
  p_role TEXT,
  p_revoked_by UUID
)
RETURNS TABLE (
  success BOOLEAN,
  error_code TEXT,
  error_message TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $func$
DECLARE
  v_auth_uid            UUID;
  v_caller_is_super     BOOLEAN := false;
  v_caller_is_admin     BOOLEAN := false;
  v_caller_active       BOOLEAN := false;
  v_target_has_super    BOOLEAN := false;
  v_super_admin_count   INTEGER := 0;
  v_role_row_id         UUID;
  v_sessions_revoked    INTEGER := 0;
  v_elevated_lost       BOOLEAN := false;
  v_deleted             INTEGER := 0;
BEGIN
  -- ---------------------------------------------------------------------------
  -- 1. Identité : un appel client ne peut pas se faire passer pour un autre
  -- ---------------------------------------------------------------------------
  v_auth_uid := auth.uid();
  IF v_auth_uid IS NOT NULL AND v_auth_uid <> p_revoked_by THEN
    RETURN QUERY SELECT false, 'IDENTITY_MISMATCH'::TEXT,
      'Identifiant appelant invalide.'::TEXT;
    RETURN;
  END IF;

  -- ---------------------------------------------------------------------------
  -- 2. Arguments : liste blanche de rôles (le frontend n'est jamais cru)
  --    Les rôles autorisés sont exactement ceux de la contrainte
  --    user_roles_role_check.
  -- ---------------------------------------------------------------------------
  IF p_target_user_id IS NULL OR p_revoked_by IS NULL THEN
    RETURN QUERY SELECT false, 'INVALID_ARGUMENT'::TEXT,
      'Cible ou appelant manquant.'::TEXT;
    RETURN;
  END IF;

  IF p_role IS NULL OR p_role NOT IN ('super_admin', 'admin', 'agent', 'moderator', 'user') THEN
    RETURN QUERY SELECT false, 'INVALID_ROLE'::TEXT,
      'Rôle inconnu ou non autorisé.'::TEXT;
    RETURN;
  END IF;

  -- ---------------------------------------------------------------------------
  -- 3. SÉRIALISATION
  --    Verrou consultatif transactionnel : toutes les révocations passent en
  --    file indienne. Libéré automatiquement au COMMIT ou au ROLLBACK, y
  --    compris en cas d'erreur (aucun risque de fuite de verrou, contrairement
  --    à la version 005 qui appelait pg_advisory_lock/pg_advisory_unlock à la
  --    main sur une dizaine de chemins).
  --
  --    IMPORTANT : toutes les lectures ci-dessous ont lieu APRÈS ce verrou.
  --    Une transaction concurrente qui attendait ici relira donc un état à
  --    jour après le COMMIT de la première, et non l'état d'avant.
  -- ---------------------------------------------------------------------------
  PERFORM pg_advisory_xact_lock(hashtext('jaspay:revoke_user_role_atomic'));

  -- ---------------------------------------------------------------------------
  -- 4. Autorisation de l'appelant, relue en base après le verrou
  --    (une seule lecture, pas de dépendance à has_role())
  -- ---------------------------------------------------------------------------
  SELECT
    COALESCE(bool_or(role = 'super_admin'), false),
    COALESCE(bool_or(role = 'admin'), false)
  INTO v_caller_is_super, v_caller_is_admin
  FROM public.user_roles
  WHERE user_id = p_revoked_by;

  IF NOT v_caller_is_super AND NOT v_caller_is_admin THEN
    RETURN QUERY SELECT false, 'INSUFFICIENT_ROLE'::TEXT,
      'Appelant sans rôle administrateur.'::TEXT;
    RETURN;
  END IF;

  SELECT COALESCE(is_active, false) INTO v_caller_active
  FROM public.profiles
  WHERE id = p_revoked_by;

  IF NOT COALESCE(v_caller_active, false) THEN
    RETURN QUERY SELECT false, 'CALLER_INACTIVE'::TEXT,
      'Compte appelant suspendu ou inactif.'::TEXT;
    RETURN;
  END IF;

  -- ---------------------------------------------------------------------------
  -- 5. Verrouillage des lignes super_admin concernées
  --    Le verrou consultatif protège de nos propres appels ; ce FOR UPDATE
  --    protège d'une suppression concurrente des mêmes lignes par un autre
  --    chemin (service_role, script, futur appel direct). Le décompte est lu
  --    après le verrou : il ne peut plus être périmé par un DELETE concurrent.
  -- ---------------------------------------------------------------------------
  IF p_role = 'super_admin' THEN
    PERFORM id FROM public.user_roles
    WHERE role = 'super_admin'
    ORDER BY user_id
    FOR UPDATE;
  END IF;

  SELECT COALESCE(bool_or(role = 'super_admin'), false) INTO v_target_has_super
  FROM public.user_roles
  WHERE user_id = p_target_user_id;

  -- ---------------------------------------------------------------------------
  -- 6. Rôles élevés : réservés au super_admin
  --
  --    Règle (décision du 30/11/2026) :
  --      - seuls les super_admin peuvent RETIRER un rôle 'admin' ou
  --        'super_admin'. Un admin qui vise l'un de ces deux rôles reçoit
  --        INSUFFICIENT_ROLE ;
  --      - un admin ne retire QUE 'agent', 'moderator' et 'user' ;
  --      - un admin ne touche jamais à un compte portant super_admin, quel que
  --        soit le rôle visé : CANNOT_REVOKE_SUPER_ADMIN.
  --
  --    Cette section est placée AVANT les protections LAST_SUPER_ADMIN /
  --    SELF_REVOKE pour que INSUFFICIENT_ROLE l'emporte, comme demandé.
  -- ---------------------------------------------------------------------------
  IF v_target_has_super AND NOT v_caller_is_super THEN
    RETURN QUERY SELECT false, 'CANNOT_REVOKE_SUPER_ADMIN'::TEXT,
      'Seul un super administrateur peut modifier les rôles d''un super administrateur.'::TEXT;
    RETURN;
  END IF;

  IF p_role IN ('admin', 'super_admin') AND NOT v_caller_is_super THEN
    RETURN QUERY SELECT false, 'INSUFFICIENT_ROLE'::TEXT,
      'Seul un super administrateur peut retirer le rôle ' || p_role || '.'::TEXT;
    RETURN;
  END IF;

  -- ---------------------------------------------------------------------------
  -- 7. Protection du dernier super_admin et de l'auto-révocation
  --    L'ordre est volontaire : LAST_SUPER_ADMIN est évalué AVANT
  --    SELF_REVOKE_SUPER_ADMIN afin que les deux codes soient réellement
  --    atteignables.
  --      - dernier super_admin qui tente de se révoquer  -> LAST_SUPER_ADMIN
  --      - super_admin parmi plusieurs qui se révoque     -> SELF_REVOKE_SUPER_ADMIN
  --    Avec l'ordre inverse, LAST_SUPER_ADMIN serait du code mort : la seule
  --    cible possible quand il ne reste qu'un super_admin est l'appelant
  --    lui-même, et SELF_REVOKE se déclencherait toujours en premier.
  -- ---------------------------------------------------------------------------
  IF p_role = 'super_admin' AND v_target_has_super THEN
    SELECT count(*) INTO v_super_admin_count
    FROM public.user_roles
    WHERE role = 'super_admin';

    IF v_super_admin_count <= 1 THEN
      RETURN QUERY SELECT false, 'LAST_SUPER_ADMIN'::TEXT,
        'Impossible de révoquer le dernier super administrateur de la plateforme.'::TEXT;
      RETURN;
    END IF;

    IF p_target_user_id = p_revoked_by THEN
      RETURN QUERY SELECT false, 'SELF_REVOKE_SUPER_ADMIN'::TEXT,
        'Auto-révocation du rôle super_admin interdite.'::TEXT;
      RETURN;
    END IF;
  END IF;

  -- ---------------------------------------------------------------------------
  -- 8. Le rôle doit réellement exister pour la cible
  -- ---------------------------------------------------------------------------
  SELECT id INTO v_role_row_id
  FROM public.user_roles
  WHERE user_id = p_target_user_id
    AND role = p_role;

  IF v_role_row_id IS NULL THEN
    RETURN QUERY SELECT false, 'ROLE_NOT_FOUND'::TEXT,
      'L''utilisateur ne possède pas ce rôle.'::TEXT;
    RETURN;
  END IF;

  -- ---------------------------------------------------------------------------
  -- 9. Suppression réelle (c'est le cœur de la réparation)
  -- ---------------------------------------------------------------------------
  DELETE FROM public.user_roles
  WHERE id = v_role_row_id;

  GET DIAGNOSTICS v_deleted = ROW_COUNT;

  IF v_deleted <> 1 THEN
    -- Aucune ligne supprimée : rien à annuler, état inchangé.
    RETURN QUERY SELECT false, 'ROLE_NOT_FOUND'::TEXT,
      'Le rôle a disparu entre la vérification et la suppression.'::TEXT;
    RETURN;
  END IF;

  -- ---------------------------------------------------------------------------
  -- 10. Sessions administratives : si la cible n'a plus AUCUN rôle élevé,
  --     toutes ses sessions admin encore ouvertes sont révoquées.
  --     admin_sessions.revoked_at est déjà utilisé par l'Edge Function pour
  --     refuser une session : aucune autre modification n'est nécessaire.
  -- ---------------------------------------------------------------------------
  SELECT NOT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = p_target_user_id
      AND role IN ('admin', 'super_admin')
  ) INTO v_elevated_lost;

  IF v_elevated_lost THEN
    UPDATE public.admin_sessions
    SET revoked_at = now()
    WHERE admin_user_id = p_target_user_id
      AND revoked_at IS NULL;

    GET DIAGNOSTICS v_sessions_revoked = ROW_COUNT;
  END IF;

  -- ---------------------------------------------------------------------------
  -- 11. Journalisation — aucune donnée sensible : pas d'e-mail, pas de jeton,
  --     pas de session_token. Uniquement des identifiants et des compteurs.
  --     C'est la SEULE écriture d'audit de cette opération : l'Edge Function
  --     ne doit pas journaliser une seconde fois (risque de doublon).
  -- ---------------------------------------------------------------------------
  INSERT INTO public.admin_actions (
    admin_user_id,
    action_type,
    target_user_id,
    target_entity_type,
    target_entity_id,
    details
  )
  VALUES (
    p_revoked_by,
    'revoke_role',
    p_target_user_id,
    'user_roles',
    v_role_row_id,
    jsonb_build_object(
      'role', p_role,
      'revoked_by', p_revoked_by,
      'sessions_revoked', v_sessions_revoked,
      'elevated_rights_lost', v_elevated_lost,
      'atomic', true
    )
  );

  RETURN QUERY SELECT true, NULL::TEXT, NULL::TEXT;
END;
$func$;

-- -----------------------------------------------------------------------------
-- Privilèges : inchangés par rapport à l'état constaté avant migration
--   {postgres=X/postgres, service_role=X/postgres}
-- CREATE OR REPLACE conserve l'ACL ; ces deux instructions sont idempotentes et
-- rendent la migration sûre même si l'ACL avait été élargie entre-temps.
-- -----------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.revoke_user_role_atomic(UUID, TEXT, UUID)
  FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.revoke_user_role_atomic(UUID, TEXT, UUID)
  TO service_role;

COMMIT;
