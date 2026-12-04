-- =============================================================================
-- JASpay — Migration 011 (version 2, corrigee apres audit du 2026-12-04)
-- Fermeture du seul privilege inutilement expose, et retrait d EXECUTE a anon
-- sur les predicats RLS
-- =============================================================================
--
-- NOTE DE VERSION
--
-- La version 1 de ce fichier reposait sur une lecture incomplete. Elle
-- affirmait que log_admin_action() etait ouverte a anon et authenticated en
-- production, et elle prevoyait de la revoquer. L audit du 2026-12-04 a montre
-- le contraire. La presente version corrige ces hypotheses et ne touche plus
-- aux fonctions deja correctement restreintes.
--
-- ETAT REEL DES PERMISSIONS EN PRODUCTION (releve le 2026-12-04, lecture seule)
--
--   fonction                      ACL constatee
--   ----------------------------  -------------------------------------------------
--   log_admin_action              {postgres, service_role}
--                                 anon=false  authenticated=false   DEJA FERMEE
--   grant_whitelisted_admin_role  {postgres, service_role, supabase_auth_admin}
--                                 anon=false  authenticated=false   DEJA FERMEE
--   handle_new_user               {postgres, anon, authenticated, service_role,
--                                  supabase_auth_admin}
--                                 anon=true   authenticated=true    A FERMER
--   has_role(uuid,text)           {postgres, anon, authenticated, service_role}
--                                 anon=true   authenticated=true    anon A RETIRER
--   is_super_admin()              {postgres, anon, authenticated, service_role}
--                                 anon=true   authenticated=true    anon A RETIRER
--   is_admin_or_super_admin()     {postgres, anon, authenticated, service_role}
--                                 anon=true   authenticated=true    anon A RETIRER
--
-- CE QUE LA VERSION 2 FAIT
--
--   1. handle_new_user() : retire EXECUTE a PUBLIC, anon et authenticated.
--      Motif : fonction de trigger, qui s execute avec les droits de son
--      proprietaire (postgres, SECURITY DEFINER). Elle n a aucune raison d etre
--      appelable en RPC depuis le client, et aucune politique RLS ne l invoque
--      (0 sur 34). Le droit de supabase_auth_admin est PRESERVE : c est lui qui
--      declenche l INSERT dans auth.users lors d une inscription Supabase Auth,
--      et PostgreSQL verifie EXECUTE sur la fonction de trigger au moment ou
--      elle se declenche. Le retirer casserait toute inscription.
--
--   2. has_role(), is_super_admin(), is_admin_or_super_admin() : retire
--      EXECUTE a anon UNIQUEMENT, et le reaffirme pour authenticated et
--      service_role.
--      Motif : ces trois fonctions sont le predicat de politiques RLS.
--      Mesure du 2026-12-04 : sur 34 politiques RLS du schema public,
--      34 visent le seul role authenticated et AUCUNE ne vise anon
--      (politiques_visant_anon = 0). Un visiteur non authentifie ne peut donc
--      pas s appuyer sur une politique pour atteindre ces fonctions.
--      authenticated conserve son droit SANS LEQUEL les politiques echoueraient
--      en « permission denied for function ».
--
--      Mesure qui motive le retrait a anon : anon possede SELECT sur toutes les
--      tables protegees (profiles, user_roles, admin_actions, admin_sessions,
--      audit_logs, platform_settings). Sans politique a son intention, ces
--      tables sont inatteignables en lecture — MAIS is_admin_or_super_admin()
--      est une fonction SECURITY DEFINER : appelee directement en RPC par anon,
--      elle s execute avec les droits de postgres et evalue public.has_role()
--      hors de toute politique. Retirer EXECUTE a anon supprime cette surface
--      sans rien retirer a authenticated.
--
--   3. log_admin_action() et grant_whitelisted_admin_role() : PAS TOUCHEES.
--      Elles sont deja fermees a anon et authenticated. Les modifier serait une
--      ecriture inutile sur un etat deja correct, et le REVOKE y produirait un
--      ACL identique au bit pres : aucune valeur, un risque de manipulation.
--
-- PROPRIETE
--
--   Aucune donnee touchee, aucun objet cree ni supprime, aucun GRANT vers une
--   nouvelle role. Idempotente : REVOKE sur un privilege absent ne produit pas
--   d erreur, et les GRANT de reaffirmation sont sans effet s ils existent.
--
--   IMPORTANT — REVOKE ... FROM PUBLIC
--   Le privilege PUBLIC (notation {=X/...}) ne figure PAS dans les ACL de
--   production relevees ci-dessus : les droits y sont nominatifs (anon,
--   authenticated). On revoque neanmoins PUBLIC en plus de anon, pour que la
--   migration reste correcte si un GRANT ... TO PUBLIC apparaissait
--   ulterieurement. C est sans effet sur l etat actuel.
-- =============================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. handle_new_user() — fermeture complete cote client
-- ---------------------------------------------------------------------------
REVOKE ALL ON FUNCTION public.handle_new_user()
  FROM PUBLIC, anon, authenticated;

-- service_role : utilise par les outils d administration et les tests.
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO service_role;

-- INDISPENSABLE : sans ce droit, le trigger on_auth_user_created ne peut plus
-- s executer lors d une inscription, et AUCUN compte ne peut plus etre cree.
GRANT EXECUTE ON FUNCTION public.handle_new_user() TO supabase_auth_admin;

-- ---------------------------------------------------------------------------
-- 2. Predicats RLS — retrait du seul anon, conservation de authenticated
-- ---------------------------------------------------------------------------
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, text)
  TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.is_super_admin()
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_super_admin()
  TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.is_admin_or_super_admin()
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin_or_super_admin()
  TO authenticated, service_role;

-- is_admin_or_super_admin() et is_super_admin() appellent has_role(). Comme
-- PostgreSQL verifie EXECUTE a chaque appel imbrique, has_role doit rester
-- executable par authenticated — c est le GRANT ci-dessus.

COMMIT;

-- ---------------------------------------------------------------------------
-- 3. Verification post-application : echoue bruyamment si l etat n est pas
--    celui attendu. Ne modifie rien.
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  v_err text := '';
BEGIN
  IF has_function_privilege('anon', 'public.handle_new_user()', 'EXECUTE') THEN
    v_err := v_err || ' handle_new_user encore ouverte a anon;';
  END IF;
  IF has_function_privilege('anon', 'public.has_role(uuid,text)', 'EXECUTE') THEN
    v_err := v_err || ' has_role encore ouverte a anon;';
  END IF;
  IF has_function_privilege('anon', 'public.is_super_admin()', 'EXECUTE') THEN
    v_err := v_err || ' is_super_admin encore ouverte a anon;';
  END IF;
  IF has_function_privilege('anon', 'public.is_admin_or_super_admin()', 'EXECUTE') THEN
    v_err := v_err || ' is_admin_or_super_admin encore ouverte a anon;';
  END IF;
  IF NOT has_function_privilege('authenticated', 'public.has_role(uuid,text)', 'EXECUTE') THEN
    v_err := v_err || ' REGRESSION has_role fermee a authenticated;';
  END IF;
  IF NOT has_function_privilege('authenticated', 'public.is_super_admin()', 'EXECUTE') THEN
    v_err := v_err || ' REGRESSION is_super_admin fermee a authenticated;';
  END IF;
  IF NOT has_function_privilege('authenticated', 'public.is_admin_or_super_admin()', 'EXECUTE') THEN
    v_err := v_err || ' REGRESSION is_admin_or_super_admin fermee a authenticated;';
  END IF;
  IF NOT has_function_privilege('supabase_auth_admin', 'public.handle_new_user()', 'EXECUTE') THEN
    v_err := v_err || ' CASSANT handle_new_user non executable par supabase_auth_admin;';
  END IF;

  IF v_err <> '' THEN
    RAISE EXCEPTION 'MIGRATION-011: verification echouee :%', v_err;
  ELSE
    RAISE NOTICE 'MIGRATION-011: verification OK — anon ferme sur les 3 predicats et handle_new_user, authenticated preserve, supabase_auth_admin preserve.';
  END IF;
END;
$$;
