-- =============================================================================
-- JASpay — Rollback de la migration 010
-- =============================================================================
--
-- OBJET
--
--   Retire la garde differee « au moins un super_admin » et le trigger de
--   journalisation des attributions automatiques, puis retablit si possible
--   la contrainte NOT NULL sur admin_actions.admin_user_id.
--
-- CE QUE CE FICHIER NE FAIT PAS, DELIBEREMENT
--
--   1. Il ne supprime AUCUNE ligne de admin_actions. Les traces
--      'assign_role_automatic' restent : elles documentent des attributions
--      qui ont reellement eu lieu. Effacer une trace d'audit pour faire
--      rentrer une contrainte serait une falsification.
--
--   2. Il ne remet PAS admin_user_id NOT NULL si des lignes a acteur NULL
--      existent. Le faire echouerait de toute facon (verifie le 2026-12-02 sur
--      le banc : ERROR 23502, « contains null values »), mais surtout, le
--      contourner en supprimant ou en reecrivant ces lignes detruirait
--      l'audit. La contrainte est donc retablie UNIQUEMENT si c'est possible
--      sans toucher aux donnees ; sinon le fichier le signale et laisse la
--      colonne nullable, ce qui est un etat sur.
--
--   3. Il n'annonce AUCUNE reussite qu'il n'a pas verifiee. Chaque etape est
--      controlee et le resultat final est affiche explicitement, y compris
--      lorsqu'il est partiel.
--
-- PROPRIETE IMPORTANTE
--
--   Ce rollback ne retablit pas un « etat de succes fictif » : il rend la base
--   a un etat SANS la garde (donc de nouveau vulnerable a la perte du dernier
--   super_admin), et il le dit. C'est un retour en arriere assume, pas une
--   reussite deguisee.
--
-- UTILISATION
--
--   psql -v ON_ERROR_STOP=1 -f rollback-010_assert_super_admin_present.sql
-- =============================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Retrait des deux triggers
-- ---------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_assert_super_admin_present ON public.user_roles;
DROP TRIGGER IF EXISTS trg_audit_automatic_super_admin_grant ON public.user_roles;

-- ---------------------------------------------------------------------------
-- 2. Retrait des deux fonctions de trigger
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.assert_super_admin_present();
DROP FUNCTION IF EXISTS public.audit_automatic_super_admin_grant();

-- ---------------------------------------------------------------------------
-- 3. Retablissement conditionnel de NOT NULL
-- ---------------------------------------------------------------------------
-- On ne retablit la contrainte que si aucune ligne a acteur NULL n'existe.
-- Le test est fait AVANT l'ALTER, dans la meme transaction, pour qu'il n'y ait
-- aucune fenetre de course entre la verification et l'application.
DO $$
DECLARE
  v_null_count bigint;
BEGIN
  SELECT count(*) INTO v_null_count
  FROM public.admin_actions
  WHERE admin_user_id IS NULL;

  IF v_null_count = 0 THEN
    ALTER TABLE public.admin_actions ALTER COLUMN admin_user_id SET NOT NULL;
    RAISE NOTICE 'ROLLBACK-010: admin_user_id reste NOT NULL (aucune ligne a acteur NULL).';
  ELSE
    RAISE NOTICE
      'ROLLBACK-010: admin_user_id LAISSE NULLABLE : % ligne(s) d audit a acteur NULL (attributions automatiques). Aucune donnee n a ete supprimee ni reecrite.',
      v_null_count;
  END IF;
END;
$$;

COMMIT;

-- ---------------------------------------------------------------------------
-- 4. Verification finale, hors transaction
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_trigger_count integer;
  v_function_count integer;
  v_notnull boolean;
  v_null_count bigint;
BEGIN
  SELECT count(*) INTO v_trigger_count
  FROM pg_trigger
  WHERE tgname IN ('trg_assert_super_admin_present', 'trg_audit_automatic_super_admin_grant')
    AND NOT tgisinternal;

  SELECT count(*) INTO v_function_count
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname IN ('assert_super_admin_present', 'audit_automatic_super_admin_grant');

  SELECT attnotnull INTO v_notnull
  FROM pg_attribute
  WHERE attrelid = 'public.admin_actions'::regclass
    AND attname = 'admin_user_id';

  SELECT count(*) INTO v_null_count
  FROM public.admin_actions
  WHERE admin_user_id IS NULL;

  RAISE NOTICE 'ROLLBACK-010: triggers restants = % (attendu 0)', v_trigger_count;
  RAISE NOTICE 'ROLLBACK-010: fonctions restantes = % (attendu 0)', v_function_count;
  RAISE NOTICE 'ROLLBACK-010: admin_user_id NOT NULL = %', v_notnull;
  RAISE NOTICE 'ROLLBACK-010: lignes d audit a acteur NULL conservees = %', v_null_count;

  IF v_trigger_count = 0 AND v_function_count = 0 THEN
    RAISE NOTICE 'ROLLBACK-010: RESULTAT = garde retiree, base revenue a l etat anterieur a 010 (sans la garde).';
  ELSE
    RAISE WARNING 'ROLLBACK-010: RESULTAT = INCOMPLET, des objets de 010 subsistent. Intervenir manuellement.';
  END IF;
END;
$$;
