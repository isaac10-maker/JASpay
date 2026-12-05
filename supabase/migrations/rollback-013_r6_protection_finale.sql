-- =============================================================================
-- JASpay — ROLLBACK de la migration 013
-- Retour a l'etat EXACT de la production : migration 010 seule
-- =============================================================================
--
-- N A PAS ETE EXECUTE EN PRODUCTION.
--
-- =============================================================================
-- LES DEUX DEFAUTS DU ROLLBACK PRECEDENT, CORRIGES ICI
-- =============================================================================
--
--   DEFAUT R1 — L'ACL N'ETAIT PAS RESTAUREE.
--     Le rollback de 010c rejouait la migration 010, dont l'instruction
--         REVOKE ALL ON FUNCTION public.assert_super_admin_present()
--           FROM PUBLIC, anon, authenticated;
--     laisse la fonction SANS droit pour authenticated. L'ACL de sortie
--     ({postgres, service_role}) etait donc differente de l'ACL d'entree : on
--     croyait revenir en arriere, on arrivait ailleurs. Un rollback qui change
--     discretement les droits est pire que pas de rollback.
--     -> Corrige : les droits sont poses EXPLICITEMENT, puis compares a
--        l'ACL relevee en production ({postgres=X, service_role=X}).
--
--   DEFAUT R2 — UNE FONCTION ORPHELINE SUBSISTAIT.
--     assert_super_admin_actif_present() survivait au rollback, sans aucun
--     trigger, avec une ACL contenant authenticated. Fonction morte, mais
--     vivante pour l'audit et pour un futur GRANT : exactement le genre de
--     residu qui fait croire plus tard qu'une protection est en place.
--     -> Corrige : suppression explicite, puis verification qu'aucune fonction
--        de garde ne subsiste hors des deux attendues.
--
-- =============================================================================
-- CE QUE LE ROLLBACK FAIT
-- =============================================================================
--   1. retire les sept triggers de la 013 ;
--   2. retire les fonctions ajoutees par la 013 ;
--   3. restaure assert_super_admin_present() dans sa version de la 010, a
--      l'identique (AFTER, differee, comptage par role seul) ;
--   4. restaure les droits EXACTS releves en production ;
--   5. verifie que la protection de la 010 est bien en place ;
--   6. verifie qu'il ne reste AUCUNE fonction orpheline ;
--   7. echoue si l'etat obtenu n'est pas exactement celui attendu.
--
-- Le rollback est transactionnel : si une verification echoue, rien n'est
-- applique.
-- =============================================================================

BEGIN;

-- =============================================================================
-- SECTION 1 — Retrait des triggers de la 013
-- =============================================================================
DROP TRIGGER IF EXISTS trg_verrou_garde_profiles             ON public.profiles;
DROP TRIGGER IF EXISTS trg_assert_super_admin_actif_present  ON public.profiles;
DROP TRIGGER IF EXISTS trg_assert_super_admin_profil_delete  ON public.profiles;
DROP TRIGGER IF EXISTS trg_refuse_truncate_profiles          ON public.profiles;

DROP TRIGGER IF EXISTS trg_verrou_garde_user_roles           ON public.user_roles;
DROP TRIGGER IF EXISTS trg_assert_super_admin_present        ON public.user_roles;
DROP TRIGGER IF EXISTS trg_refuse_truncate_user_roles        ON public.user_roles;

-- =============================================================================
-- SECTION 2 — Retrait des fonctions ajoutees par la 013
-- =============================================================================
DROP FUNCTION IF EXISTS public.r6_verrou_garde_super_admin();
DROP FUNCTION IF EXISTS public.refuse_truncate_garde_super_admin();
DROP FUNCTION IF EXISTS public.assert_super_admin_actif_present();

-- =============================================================================
-- SECTION 3 — Restauration de la garde de la 010, a l'identique
-- =============================================================================
-- Corps repris mot pour mot de 010_assert_super_admin_present.sql.
-- Ne pas "ameliorer" ici : le rollback doit rendre l'etat anterieur, pas une
-- variante. Toute amelioration doit passer par une nouvelle migration.
-- =============================================================================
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

  -- Trigger AFTER : la valeur de retour est ignoree.
  RETURN NULL;
END;
$function$;

-- =============================================================================
-- SECTION 4 — Restauration EXACTE des droits (defaut R1)
-- =============================================================================
-- ACL relevee en production le 2026-12-04 :
--   assert_super_admin_present  {postgres=X/postgres, service_role=X/postgres}
--   anon = false, authenticated = false
--
-- On REVOKE tout, puis on accorde uniquement service_role. service_role n'est
-- jamais dans PUBLIC, donc ce GRANT suffit a reproduire l'ACL exacte. La 013
-- accordait deja ce droit : l'instruction est idempotente.
-- =============================================================================
REVOKE ALL ON FUNCTION public.assert_super_admin_present() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.assert_super_admin_present() FROM anon;
REVOKE ALL ON FUNCTION public.assert_super_admin_present() FROM authenticated;
GRANT EXECUTE ON FUNCTION public.assert_super_admin_present() TO service_role;

-- =============================================================================
-- SECTION 4bis — Restauration des privileges TRUNCATE
-- =============================================================================
-- La 013 retire TRUNCATE a anon et authenticated. Le rollback doit le rendre :
-- l'etat de production le possede sur les 14 tables. Sans cette restauration,
-- le rollback laisserait un etat PLUS restrictif que celui d'origine, ce qui
-- n'est pas un rollback mais un changement de politique non decide.
-- =============================================================================
GRANT TRUNCATE ON ALL TABLES IN SCHEMA public TO anon;
GRANT TRUNCATE ON ALL TABLES IN SCHEMA public TO authenticated;

-- =============================================================================
-- SECTION 5 — Restauration du trigger de la 010
-- =============================================================================
-- Signature exacte relevee en production :
--   tgtype = 29 (ROW | BEFORE ? non : AFTER | INSERT | DELETE | UPDATE)
--   tgdeferrable = true, tginitdeferred = true, tgenabled = 'O'
-- =============================================================================
CREATE CONSTRAINT TRIGGER trg_assert_super_admin_present
  AFTER INSERT OR UPDATE OR DELETE ON public.user_roles
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION public.assert_super_admin_present();

-- =============================================================================
-- SECTION 6 — Verifications : le rollback echoue s'il n'est pas exact
-- =============================================================================
DO $rollback$
DECLARE
  v_trg          record;
  v_acl          text;
  v_orphelines   integer;
  v_reste013     integer;
  v_trunc_restaure integer;
  v_nb_tables   integer;
BEGIN
  -- 6.1 — le trigger de la 010 est present, avec la bonne signature
  SELECT t.tgtype, t.tgenabled::text AS mode, t.tgdeferrable, t.tginitdeferred
    INTO v_trg
    FROM pg_trigger t
    JOIN pg_class c     ON c.oid = t.tgrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public'
     AND c.relname = 'user_roles'
     AND t.tgname  = 'trg_assert_super_admin_present'
     AND NOT t.tgisinternal;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'ROLLBACK 013: le trigger trg_assert_super_admin_present est absent.';
  END IF;

  IF v_trg.tgtype <> 29 THEN
    RAISE EXCEPTION 'ROLLBACK 013: tgtype=% (attendu 29, valeur de production).', v_trg.tgtype;
  END IF;
  IF v_trg.mode <> 'O' THEN
    RAISE EXCEPTION 'ROLLBACK 013: mode=% (attendu O, valeur de production).', v_trg.mode;
  END IF;
  IF NOT (v_trg.tgdeferrable AND v_trg.tginitdeferred) THEN
    RAISE EXCEPTION 'ROLLBACK 013: trigger non differe (attendu DEFERRABLE INITIALLY DEFERRED).';
  END IF;

  -- 6.2 — l'ACL est exactement celle de la production (defaut R1)
  SELECT p.proacl::text INTO v_acl
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'assert_super_admin_present';

  IF v_acl <> '{postgres=X/postgres,service_role=X/postgres}' THEN
    RAISE EXCEPTION 'ROLLBACK 013: ACL inattendue -> %. Attendu {postgres=X/postgres,service_role=X/postgres}.', v_acl;
  END IF;

  IF has_function_privilege('anon',          'public.assert_super_admin_present()', 'EXECUTE') THEN
    RAISE EXCEPTION 'ROLLBACK 013: anon possede encore EXECUTE.';
  END IF;
  IF has_function_privilege('authenticated', 'public.assert_super_admin_present()', 'EXECUTE') THEN
    RAISE EXCEPTION 'ROLLBACK 013: authenticated possede encore EXECUTE.';
  END IF;

  -- 6.3 — aucune fonction de garde orpheline (defaut R2)
  SELECT count(*) INTO v_orphelines
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public'
     AND p.proname IN (
       'assert_super_admin_actif_present',
       'refuse_truncate_garde_super_admin',
       'r6_verrou_garde_super_admin',
       'prendre_verrou_garde_super_admin'
     );

  IF v_orphelines <> 0 THEN
    RAISE EXCEPTION 'ROLLBACK 013: % fonction(s) de garde orpheline(s) subsiste(nt).', v_orphelines;
  END IF;

  -- 6.4 — aucun trigger de la 013 ne subsiste
  SELECT count(*) INTO v_reste013
    FROM pg_trigger t
    JOIN pg_class c     ON c.oid = t.tgrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public'
     AND NOT t.tgisinternal
     AND t.tgname IN (
       'trg_verrou_garde_profiles',
       'trg_verrou_garde_user_roles',
       'trg_assert_super_admin_actif_present',
       'trg_assert_super_admin_profil_delete',
       'trg_refuse_truncate_profiles',
       'trg_refuse_truncate_user_roles'
     );

  IF v_reste013 <> 0 THEN
    RAISE EXCEPTION 'ROLLBACK 013: % trigger(s) de la 013 subsiste(nt).', v_reste013;
  END IF;

  -- 6.5 — TRUNCATE restaure a anon et authenticated (etat de production)
  SELECT count(*) INTO v_trunc_restaure
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public'
     AND c.relkind = 'r'
     AND has_table_privilege('anon',          c.oid, 'TRUNCATE')
     AND has_table_privilege('authenticated', c.oid, 'TRUNCATE');

  SELECT count(*) INTO v_nb_tables
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public' AND c.relkind = 'r';

  IF v_trunc_restaure <> v_nb_tables THEN
    RAISE EXCEPTION 'ROLLBACK 013: TRUNCATE restaure sur % table(s) seulement sur %.', v_trunc_restaure, v_nb_tables;
  END IF;

  RAISE NOTICE 'ROLLBACK 013: etat de production restaure et verifie (tgtype=29, mode=O, differe, ACL exacte, 0 orpheline, 0 trigger 013, TRUNCATE restaure).';
END;
$rollback$;

COMMIT;

-- =============================================================================
-- SECTION 7 — Non-regression apres rollback
-- =============================================================================
-- A executer apres le COMMIT, avec r6-final/run-tests-rollback.sh
--
-- La encore, ne PAS conclure sur un simple "pas d'erreur". Ce qui doit etre
-- verifie, et qui sera rapporte :
--   * la garde de la 010 est de nouveau ACTIVE, et elle protege encore la
--     revocation du dernier role super_admin (seul invariant qu'elle couvre) ;
--   * elle NE protege PAS la suspension, la suppression de profil ni TRUNCATE :
--     c'est precisement ce que la 013 apportait. Le rollback rend donc la
--     plateforme MOINS protegee. C'est attendu, et ce doit etre dit.
-- =============================================================================
