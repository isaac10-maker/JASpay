-- =============================================================================
-- JASpay — Migration 017 : reconstruire public.rate_limit_attempts
-- =============================================================================
--
-- ETAT DE CE FICHIER : proposition soumise a revue.
--   * N'A PAS ETE APPLIQUEE EN PRODUCTION.
--   * Aucune donnee, aucun privilege, aucun secret modifie en production.
--
-- OBJET
--
--   `public.rate_limit_attempts` compte les tentatives de connexion echouees
--   par email. Elle est lue et ecrite par l'Edge Function `jaspay-rate-limit`
--   via `service_role`. Elle existe en production mais n'est creee par AUCUNE
--   migration. Une base reconstruite perdrait la limitation de debit, et
--   `jaspay-rate-limit` tomberait en erreur a chaque appel.
--
--   Cette migration rend la STRUCTURE reconstructible. Elle ne cree AUCUNE
--   ligne : la table ne contient que des evenements d'exploitation, jamais a
--   versionner.
--
-- STRUCTURE : RELEVEE, PAS DEDUITE
--
--   Relevé en lecture seule sur la base de production le 2026-12-05 :
--     - 5 colonnes : id (uuid, PK, gen_random_uuid()), email (text, NOT NULL),
--       attempt_type (text, NOT NULL, DEFAULT 'login'), created_at
--       (timestamptz, NOT NULL, DEFAULT now()), ip_address (text, NULL) ;
--     - 1 cle primaire ;
--     - 1 index non unique : idx_rate_limit_email_type_created
--       sur (email, attempt_type, created_at DESC) ;
--     - aucun trigger ;
--     - RLS activee, AUCUNE politique ;
--     - privileges : anon, authenticated et service_role ont tous les droits
--       de table, mais aucune politique n'existe : RLS bloque donc tout acces
--       client. Seul service_role passe.
--
-- CE QUE CETTE MIGRATION NE FAIT PAS
--
--   * Aucune suppression ni remplacement de table existante.
--   * Elle n'accorde rien a anon ni a authenticated. C'est volontaire : en
--     production ces roles possedent deja les privileges de table, mais la
--     RLS sans politique les neutralise. Reproduire cette situation serait un
--     contresens ; on ne donne donc que ce qui est necessaire, a service_role.
--     L'ecart residuel (privileges de table excedentaires en production) est
--     signale dans le rapport, il releve de la migration 012.
--   * Aucune purge automatique des lignes anciennes. La table grossit avec le
--     temps ; une purge planifiee serait un chantier a part, non traite ici.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Table
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.rate_limit_attempts (
  id            uuid        NOT NULL DEFAULT gen_random_uuid(),
  email         text        NOT NULL,
  attempt_type  text        NOT NULL DEFAULT 'login',
  created_at    timestamptz NOT NULL DEFAULT now(),
  ip_address    text        NULL
);

COMMENT ON TABLE public.rate_limit_attempts IS
  'Tentatives de connexion echouees, lues et ecrites par jaspay-rate-limit via service_role. Aucune politique RLS.';
COMMENT ON COLUMN public.rate_limit_attempts.email IS
  'Adresse email de la tentative, normalisee en minuscules par jaspay-rate-limit.';

-- -----------------------------------------------------------------------------
-- 2. Cle primaire
-- -----------------------------------------------------------------------------

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.rate_limit_attempts'::regclass
      AND conname = 'rate_limit_attempts_pkey'
  ) THEN
    ALTER TABLE public.rate_limit_attempts
      ADD CONSTRAINT rate_limit_attempts_pkey PRIMARY KEY (id);
  END IF;
END
$$;

-- -----------------------------------------------------------------------------
-- 3. Index de comptage
--    Ordre DESC sur created_at : les requetes de jaspay-rate-limit comptent les
--    tentatives des N dernieres minutes pour un couple (email, attempt_type).
-- -----------------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_rate_limit_email_type_created
  ON public.rate_limit_attempts (email, attempt_type, created_at DESC);

-- -----------------------------------------------------------------------------
-- 4. RLS sans aucune politique
-- -----------------------------------------------------------------------------

ALTER TABLE public.rate_limit_attempts ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- 5. Privileges
--    service_role uniquement.
-- -----------------------------------------------------------------------------

GRANT SELECT, INSERT, UPDATE, DELETE ON public.rate_limit_attempts TO service_role;

COMMIT;
