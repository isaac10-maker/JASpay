-- =============================================================================
-- JASpay — Migration 015 : reconstruire public.payment_instructions
-- =============================================================================
--
-- ETAT DE CE FICHIER : proposition soumise a revue.
--   * N'A PAS ETE APPLIQUEE EN PRODUCTION.
--   * Aucune donnee, aucun privilege, aucun secret modifie en production.
--   * A tester sur base isolee avant toute application.
--
-- OBJET
--
--   `public.payment_instructions` existe en production mais AUCUNE migration
--   ne la cree. Une base reconstruite depuis le depot ne l'aurait donc pas, et
--   `jaspay-config` degraderait silencieusement : plus d'instruction de depot,
--   donc plus de `requires_receipt`, donc plus de preuve exigee a l'agent.
--   C'est la consequence directe du defaut C1 releve a l'audit.
--
--   Cette migration rend la STRUCTURE reconstructible. Elle ne cree AUCUNE
--   ligne : les instructions reelles sont des donnees d'exploitation, elles se
--   restaurent separement (voir docs/ETAT-MIGRATIONS-LOT4.md, section 5).
--
-- STRUCTURE : RELEVEE, PAS DEDUITE
--
--   Relevé en lecture seule sur la base de production le 2026-12-05 :
--     - 12 colonnes, types, NULL/NOT NULL et valeurs par defaut identiques ;
--     - 1 cle primaire, 2 cles etrangeres, 1 contrainte d'unicite,
--       1 contrainte de verification sur `direction` ;
--     - 2 index (cle primaire, unicite) ;
--     - RLS activee, 1 politique `payment_instructions_read` (SELECT,
--       role authenticated, condition is_active = true) ;
--     - aucun trigger.
--   Chaque element ci-dessous vient de ce releve, aucun n'est suppose.
--
-- CE QUE CETTE MIGRATION NE FAIT PAS
--
--   * Elle ne SUPPRIME ni ne REMPLACE jamais une table existante : toutes les
--     instructions sont gardees par IF NOT EXISTS. Sur une base ou la table
--     existe deja, chaque instruction est un no-op.
--   * Elle n'ecrit aucune valeur USSD et aucun numero marchand. Le schema
--     prevoit les colonnes, pas leur contenu.
--   * Elle ne modifie aucune politique RLS existante : la politique n'est
--     creee que si elle est absente, et elle reproduit exactement celle
--     relevee en production.
--   * Elle n'accorde aucun privilege a `anon`. En production, `anon` possede
--     aujourd'hui SELECT/INSERT/UPDATE/DELETE sur cette table sans politique
--     correspondante ; c'est une anomalie traitee par la migration 012, non
--     par celle-ci, pour ne pas melanger deux sujets.
--
-- IDEMPOTENCE
--
--   Le fichier peut etre rejoue sans erreur et sans effet. Verifie sur base
--   isolee : deuxieme passage sans modification de structure.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Table
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.payment_instructions (
  id                uuid        NOT NULL DEFAULT gen_random_uuid(),
  provider_id       uuid        NOT NULL,
  bookmaker_id      uuid        NULL,
  direction         text        NOT NULL,
  ussd_code         text        NULL,
  merchant_number   text        NULL,
  merchant_name     text        NULL,
  requires_receipt  boolean     NOT NULL DEFAULT false,
  note              text        NULL,
  is_active         boolean     NOT NULL DEFAULT true,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.payment_instructions IS
  'Instruction de paiement (USSD, numero marchand) par operateur, bookmaker et sens. Source unique de requires_receipt lue par jaspay-config.';
COMMENT ON COLUMN public.payment_instructions.direction IS
  'deposit ou withdrawal. Aucune instruction withdrawal n existe en production au 2026-12-05.';
COMMENT ON COLUMN public.payment_instructions.requires_receipt IS
  'Si vrai, une preuve de depot est exigee par jaspay-transactions (code RECEIPT_REQUIRED).';

-- -----------------------------------------------------------------------------
-- 2. Contraintes
--    Ajoutees separement pour rester idempotentes sur une base ou la table
--    existe deja sans qu on puisse savoir lesquelles manquent.
-- -----------------------------------------------------------------------------

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.payment_instructions'::regclass
      AND conname = 'payment_instructions_pkey'
  ) THEN
    ALTER TABLE public.payment_instructions
      ADD CONSTRAINT payment_instructions_pkey PRIMARY KEY (id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.payment_instructions'::regclass
      AND conname = 'payment_instructions_provider_id_fkey'
  ) THEN
    ALTER TABLE public.payment_instructions
      ADD CONSTRAINT payment_instructions_provider_id_fkey
      FOREIGN KEY (provider_id) REFERENCES public.payment_providers(id) ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.payment_instructions'::regclass
      AND conname = 'payment_instructions_bookmaker_id_fkey'
  ) THEN
    ALTER TABLE public.payment_instructions
      ADD CONSTRAINT payment_instructions_bookmaker_id_fkey
      FOREIGN KEY (bookmaker_id) REFERENCES public.bookmakers(id) ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.payment_instructions'::regclass
      AND conname = 'payment_instructions_provider_id_bookmaker_id_direction_key'
  ) THEN
    ALTER TABLE public.payment_instructions
      ADD CONSTRAINT payment_instructions_provider_id_bookmaker_id_direction_key
      UNIQUE (provider_id, bookmaker_id, direction);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.payment_instructions'::regclass
      AND conname = 'payment_instructions_direction_check'
  ) THEN
    ALTER TABLE public.payment_instructions
      ADD CONSTRAINT payment_instructions_direction_check
      CHECK (direction = ANY (ARRAY['deposit'::text, 'withdrawal'::text]));
  END IF;
END
$$;

-- -----------------------------------------------------------------------------
-- 3. RLS et politique de lecture
--    Reproduit exactement la politique relevee : SELECT, authenticated,
--    condition is_active = true.
-- -----------------------------------------------------------------------------

ALTER TABLE public.payment_instructions ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policy
    WHERE polrelid = 'public.payment_instructions'::regclass
      AND polname = 'payment_instructions_read'
  ) THEN
    CREATE POLICY payment_instructions_read
      ON public.payment_instructions
      FOR SELECT
      TO authenticated
      USING (is_active = true);
  END IF;
END
$$;

-- -----------------------------------------------------------------------------
-- 4. Privileges
--    service_role : acces complet (Edge Functions jaspay-config et
--    jaspay-transactions lisent l instruction via service_role).
--    authenticated : SELECT seulement, la politique RLS limitant deja a
--    is_active = true.
--    anon : rien. Aucun octroi, volontairement.
-- -----------------------------------------------------------------------------

GRANT SELECT, INSERT, UPDATE, DELETE ON public.payment_instructions TO service_role;
GRANT SELECT ON public.payment_instructions TO authenticated;

COMMIT;
