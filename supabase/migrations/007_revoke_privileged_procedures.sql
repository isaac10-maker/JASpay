-- ===========================================================================
-- JASpay — Migration 007 : révocation des privilèges sur les procédures
--                       privilégiées
-- Date : 2026-11-29
-- Suite à l'audit de sécurité : assign_user_role() et create_first_super_admin()
-- étaient exécutables par les rôles anon et authenticated, c'est-à-dire par
-- n'importe quel visiteur non authentifié via PostgREST (/rest/v1/rpc/...).
--
-- Ce que fait cette migration :
--   REVOKE ALL ... FROM PUBLIC, anon, authenticated sur les trois procédures
--   concernées. Aucune fonction n'est supprimée. service_role conserve ses
--   droits. Les droits de supabase_auth_admin sur grant_whitelisted_admin_role()
--   et handle_new_user() ne sont PAS touchés (l'attribution automatique du rôle
--   à l'inscription en dépend).
--
-- Justification du verrouillage :
--   - assign_user_role : contrôle d'autorisation interne, mais aucune raison
--     d'être joignable sans être connecté.
--   - create_first_super_admin(text) / () : refusent tant qu'un super_admin
--     existe ; si ce rôle venait à disparaître (restauration, nettoyage),
--     n'importe quel appelant non authentifié pourrait promouvoir le compte
--     de son choix. Ces procédures ne sont appelées par AUCUN code du dépôt
--     (vérifié par grep dans supabase/functions, server/ et client/src).
--
-- Vérifié après application : has_function_privilege() = false pour anon et
-- authenticated, true pour service_role. Retour arrière conservé hors dépôt
-- dans backup-acl-007-rollback.sql.
--
-- Le tout en une seule transaction : si une instruction échoue, rien n'est
-- appliqué.
-- ===========================================================================

BEGIN;

REVOKE ALL ON PROCEDURE public.assign_user_role(uuid, text, uuid) FROM PUBLIC, anon, authenticated;

REVOKE ALL ON PROCEDURE public.create_first_super_admin(text) FROM PUBLIC, anon, authenticated;

REVOKE ALL ON PROCEDURE public.create_first_super_admin() FROM PUBLIC, anon, authenticated;

COMMIT;
