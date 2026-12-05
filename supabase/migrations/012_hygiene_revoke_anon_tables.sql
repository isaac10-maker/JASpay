-- =============================================================================
-- JASpay — Migration 012 (DOSSIER DE REVUE, NON APPLIQUEE)
-- Hygiene : retirer a anon les privileges de table dont il n a aucun usage
-- =============================================================================
--
-- ETAT DE CE FICHIER : proposition soumise a revue. Aucune application.
--
-- -----------------------------------------------------------------------------
-- 1. CE QUI A ETE MESURE EN PRODUCTION (2026-12-04, lecture seule)
-- -----------------------------------------------------------------------------
--
-- 17 tables dans le schema public. RLS active sur les 17.
-- Politiques visant anon : 0 sur toutes les tables.
--
--   table                     SELECT  INSERT  UPDATE  DELETE  politiques
--   ------------------------  ------  ------  ------  ------  ----------
--   admin_actions               oui     oui     oui     oui        2
--   admin_sessions              oui     oui     oui     oui        3
--   admin_whitelist             non     non     non     non        0
--   announcements               oui     oui     oui     oui        2
--   audit_logs                  oui     oui     oui     oui        1
--   bookmakers                  oui     oui     oui     oui        1
--   payment_instructions        oui     oui     oui     oui        1
--   payment_methods             oui     oui     oui     oui        1
--   payment_providers           oui     oui     oui     oui        1
--   platform_settings           oui     oui     oui     oui        3
--   profiles                    oui     oui     oui     oui        6
--   rate_limit_attempts         oui     oui     oui     oui        0
--   role_permissions            oui     oui     oui     oui        1
--   transaction_events          non     non     non     non        2
--   transactions                non     non     non     non        3
--   user_roles                  oui     oui     oui     oui        3
--   user_saved_numbers          oui     oui     oui     oui        4
--
-- 14 tables accordent donc SELECT + INSERT + UPDATE + DELETE a anon.
-- Aucune politique ne visant anon, la RLS renvoie 0 ligne et bloque toute
-- ecriture : ces privileges sont INERTES aujourd hui. Ils ne le resteraient
-- pas si une politique visant anon etait ajoutee un jour par inadvertance.
-- C est un durcissement en profondeur, PAS la correction d une fuite active.
--
-- Verifie en production : GET sur les 6 tables sensibles avec la cle anon
-- renvoie HTTP 200 et 0 ligne. La RLS tient.
--
-- -----------------------------------------------------------------------------
-- 2. CE QUE LE FRONTEND APPELLE AVANT CONNEXION (verifie par grep)
-- -----------------------------------------------------------------------------
--
-- Pages publiques : Register, Login, ForgotPassword, ResetPassword,
-- AuthCallback, GoogleButton, ResendConfirmation.
--
--   - aucune n appelle supabase.from(...) ni supabase.rpc(...) ;
--   - toutes passent par supabase.auth.signUp / signInWithPassword /
--     resetPasswordForEmail / resend / updateUser, soit l API GoTrue,
--     qui ne touche AUCUNE table du schema public en tant que anon ;
--   - lib/rateLimit.js appelle une Edge Function, pas une table.
--
-- Le seul acces aux tables du client se trouve dans context/AuthContext.jsx,
-- fonction loadAccount(userId), qui lit profiles et user_roles. Elle n est
-- appelee que depuis deux endroits, tous deux gardes par une session :
--     if (s?.user) { ... await loadAccount(s.user.id); }
--     if (!newSession?.user) { ... return; }
-- Autrement dit loadAccount n est JAMAIS atteinte sans session : elle
-- s execute toujours avec le role authenticated, jamais avec anon.
--
-- CONCLUSION : aucun parcours avant connexion ne depend des privileges de
-- table de anon. Les retirer ne casse ni l inscription, ni la connexion, ni
-- le mot de passe oublie.
--
-- -----------------------------------------------------------------------------
-- 3. CE QUE CETTE MIGRATION FERAIT
-- -----------------------------------------------------------------------------
--
-- REVOKE ALL sur les 14 tables ou anon possede des privileges ET ou aucune
-- politique ne le vise (soit les 14, la condition est vraie pour toutes).
--
-- Elle NE TOUCHE PAS :
--   - authenticated (les 7 politiques a predicat et toutes les autres en
--     dependent, et loadAccount tourne sous ce role) ;
--   - service_role (Edge Functions, outils d administration) ;
--   - les tables admin_whitelist, transaction_events, transactions, qui
--     n accordent deja rien a anon ;
--   - la RLS, les politiques, les GRANT sur les fonctions (011) ;
--   - auth.* : GoTrue n est pas concerne.
--
-- ATTENTION : ce REVOKE rend anon structurellement incapable de lire ces
-- tables, meme si une politique visant anon apparaissait plus tard. C est
-- l effet recherche. Si un jour un parcours public doit lire une table, il
-- faudra un GRANT explicite sur CETTE table, et ce sera un choix documente
-- plutot qu un oubli.
--
-- -----------------------------------------------------------------------------
-- 4. PORTEE REELLE — ne pas surinterpreter
-- -----------------------------------------------------------------------------
--
-- Cette migration ferme une porte qui est DEJA verrouillee par la RLS. Elle
-- n a aucun effet observable sur le comportement actuel de l application.
-- C est de l hygiene, pas un correctif d incident. A traiter comme tel :
-- sans urgence, mais sans raison d attendre non plus.
-- =============================================================================

BEGIN;

REVOKE ALL ON TABLE public.admin_actions       FROM anon;
REVOKE ALL ON TABLE public.admin_sessions      FROM anon;
REVOKE ALL ON TABLE public.announcements       FROM anon;
REVOKE ALL ON TABLE public.audit_logs          FROM anon;
REVOKE ALL ON TABLE public.bookmakers          FROM anon;
REVOKE ALL ON TABLE public.payment_instructions FROM anon;
REVOKE ALL ON TABLE public.payment_methods     FROM anon;
REVOKE ALL ON TABLE public.payment_providers   FROM anon;
REVOKE ALL ON TABLE public.platform_settings   FROM anon;
REVOKE ALL ON TABLE public.profiles            FROM anon;
REVOKE ALL ON TABLE public.rate_limit_attempts FROM anon;
REVOKE ALL ON TABLE public.role_permissions    FROM anon;
REVOKE ALL ON TABLE public.user_roles          FROM anon;
REVOKE ALL ON TABLE public.user_saved_numbers  FROM anon;

COMMIT;

-- =============================================================================
-- 5. VERIFICATION — ne modifie rien, echoue bruyamment si l etat n est pas bon
-- =============================================================================
DO $$
DECLARE
  v_tables text[] := ARRAY['admin_actions','admin_sessions','announcements','audit_logs','bookmakers','payment_instructions','payment_methods','payment_providers','platform_settings','profiles','rate_limit_attempts','role_permissions','user_roles','user_saved_numbers'];
  v_t text;
  v_err text := '';
BEGIN
  FOREACH v_t IN ARRAY v_tables LOOP
    IF has_table_privilege('anon', 'public.' || v_t, 'SELECT')
       OR has_table_privilege('anon', 'public.' || v_t, 'INSERT')
       OR has_table_privilege('anon', 'public.' || v_t, 'UPDATE')
       OR has_table_privilege('anon', 'public.' || v_t, 'DELETE') THEN
      v_err := v_err || ' anon a encore un privilege sur ' || v_t || ';';
    END IF;
    -- authenticated doit conserver ses droits : c est le role du client connecte.
    IF NOT has_table_privilege('authenticated', 'public.' || v_t, 'SELECT') THEN
      v_err := v_err || ' REGRESSION authenticated a perdu SELECT sur ' || v_t || ';';
    END IF;
    IF NOT has_table_privilege('service_role', 'public.' || v_t, 'SELECT') THEN
      v_err := v_err || ' REGRESSION service_role a perdu SELECT sur ' || v_t || ';';
    END IF;
  END LOOP;

  IF v_err <> '' THEN
    RAISE EXCEPTION 'MIGRATION-012: verification echouee :%', v_err;
  ELSE
    RAISE NOTICE 'MIGRATION-012: OK — anon sans privilege sur les 14 tables, authenticated et service_role preserves.';
  END IF;
END
$$;

-- =============================================================================
-- 6. ROLLBACK
-- =============================================================================
-- Restaure l etat releve en section 1 (les 14 tables ouvertes, les 3 autres
-- deja fermees et donc non concernees). Ecrit en dur : il ne devine rien.
-- Ne rouvre jamais admin_whitelist, transaction_events ni transactions,
-- qui n accordaient rien a anon avant 012.
-- -----------------------------------------------------------------------------
-- BEGIN;
-- GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.admin_actions        TO anon;
-- GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.admin_sessions       TO anon;
-- GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.announcements        TO anon;
-- GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.audit_logs           TO anon;
-- GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.bookmakers           TO anon;
-- GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.payment_instructions TO anon;
-- GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.payment_methods      TO anon;
-- GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.payment_providers    TO anon;
-- GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.platform_settings    TO anon;
-- GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.profiles             TO anon;
-- GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.rate_limit_attempts  TO anon;
-- GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.role_permissions     TO anon;
-- GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_roles           TO anon;
-- GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.user_saved_numbers   TO anon;
-- COMMIT;
--
-- LIMITE, identique a celle de 011 : la restauration est exacte seulement si
-- l ACL relevee en section 1 est toujours celle en vigueur au moment du
-- rollback. Consigner pg_class.relacl des 14 tables AVANT d appliquer 012.
-- =============================================================================
