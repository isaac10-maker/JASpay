-- =============================================================================
-- JASpay — Rollback de la migration 011 (version 2)
-- =============================================================================
--
-- OBJET
--
--   Restaure les ACL telles qu elles etaient AVANT 011, fonction par fonction,
--   et refuse de rouvrir ce qui n etait pas ouvert.
--
-- ACL DE REFERENCE (relevees en production le 2026-12-04, avant 011)
--
--   handle_new_user              {postgres, anon, authenticated, service_role,
--                                 supabase_auth_admin}
--   has_role(uuid,text)          {postgres, anon, authenticated, service_role}
--   is_super_admin()             {postgres, anon, authenticated, service_role}
--   is_admin_or_super_admin()    {postgres, anon, authenticated, service_role}
--   log_admin_action             {postgres, service_role}       <- non touchee
--   grant_whitelisted_admin_role {postgres, service_role, supabase_auth_admin}
--                                                               <- non touchee
--
-- CE QUE CE ROLLBACK FAIT, ET CE QU IL REFUSE DE FAIRE
--
--   Il rend EXECUTE a anon et authenticated sur les QUATRE fonctions que 011 a
--   fermees, et a personne d autre. Il n accorde rien a PUBLIC.
--
--   Il ne touche PAS log_admin_action ni grant_whitelisted_admin_role : 011 ne
--   les a jamais modifiees, donc il n y a rien a restaurer. Les rouvrir a anon
--   serait un elargissement que personne n a demande — et rouvrir
--   log_admin_action a anon permettrait d injecter de fausses traces d audit
--   avec les droits de postgres, la cle anon etant publique.
--
--   Il reaffirme le droit de supabase_auth_admin sur handle_new_user : sans lui,
--   aucune inscription n est plus possible.
--
-- LIMITE A CONNAITRE — LA RESTAURATION EXACTE N EST GARANTIE QUE SI L ACL
-- D AVANT 011 ETAIT CELLE RELEVEE CI-DESSUS. Si un GRANT a ete ajoute entre
-- l audit et l application de 011, ce rollback ne le restaure pas (il ne peut
-- pas deviner un etat qu il n a pas observe). La parade est de relever l ACL
-- par pg_proc.proacl AVANT d appliquer 011 et de consigner la sortie : c est
-- cette sortie, et non ce fichier, qui fait foi en cas de litige.
--
-- UTILISATION
--
--   psql -v ON_ERROR_STOP=1 -f rollback-011_revoke_privileged_definer_functions.sql
-- =============================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. handle_new_user : retour a anon + authenticated (+ service_role et
--    supabase_auth_admin, deja presents, reaffirmes par securite)
-- ---------------------------------------------------------------------------
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO service_role;
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO supabase_auth_admin;

-- ---------------------------------------------------------------------------
-- 2. Predicats RLS : retour a anon + authenticated
-- ---------------------------------------------------------------------------
GRANT EXECUTE ON FUNCTION public.has_role(uuid, text) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_super_admin() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_admin_or_super_admin() TO anon, authenticated, service_role;

COMMIT;

-- ---------------------------------------------------------------------------
-- 3. Affichage explicite de l etat restaure, et avertissement si la faille
--    rouverte est significative
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_anon_predicat boolean;
  v_auth_predicat boolean;
  v_anon_log      boolean;
  v_anon_grant    boolean;
BEGIN
  v_anon_predicat := has_function_privilege('anon', 'public.is_admin_or_super_admin()', 'EXECUTE');
  v_auth_predicat := has_function_privilege('authenticated', 'public.is_admin_or_super_admin()', 'EXECUTE');
  v_anon_log      := has_function_privilege('anon', 'public.log_admin_action(uuid,text,uuid,text,uuid,jsonb)', 'EXECUTE');
  v_anon_grant    := has_function_privilege('anon', 'public.grant_whitelisted_admin_role()', 'EXECUTE');

  RAISE NOTICE 'ROLLBACK-011: predicats RLS  anon=% authenticated=%  (attendu true/true)', v_anon_predicat, v_auth_predicat;
  RAISE NOTICE 'ROLLBACK-011: log_admin_action anon=%  (attendu false : 011 ne l a jamais touchee)', v_anon_log;
  RAISE NOTICE 'ROLLBACK-011: grant_whitelisted_admin_role anon=%  (attendu false)', v_anon_grant;

  IF v_anon_predicat THEN
    RAISE WARNING
      'ROLLBACK-011: les predicats RLS sont de nouveau executables par anon. anon possede SELECT sur les tables protegees mais aucune politique ne le vise : l exposition reste limitee a l appel RPC direct des predicats. Etat temporaire, a corriger en reappliquant 011.';
  END IF;

  IF v_anon_log OR v_anon_grant THEN
    RAISE WARNING
      'ROLLBACK-011: UNE FONCTION QUE 011 N AVAIT PAS TOUCHEE EST OUVERTE A anon. Ce n est PAS un retour a l etat anterieur : verifier les GRANT immediatement.';
  ELSE
    RAISE NOTICE 'ROLLBACK-011: log_admin_action et grant_whitelisted_admin_role restent fermees a anon (conforme a l etat anterieur a 011).';
  END IF;
END;
$$;
