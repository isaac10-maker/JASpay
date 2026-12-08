-- =============================================================================
-- SAUVEGARDE LOGIQUE DU SCHEMA DE PRODUCTION — JASpay
-- Projet Supabase : gdnluwetyoejfqaeoioa (eu-west-1, PostgreSQL 17.12)
-- Extraite le : 2026-11-16 (lecture seule, aucune ecriture en production)
-- Source : vues systeme PostgreSQL (pg_class, pg_attribute, pg_constraint,
--          pg_index, pg_policy, pg_proc, pg_trigger) via l'API de requete.
--
-- CE QUE CE FICHIER CONTIENT
--   - les 17 tables du schema public, avec types, NOT NULL et DEFAULT
--   - les 71 index (dont cles primaires et contraintes d'unicite)
--   - les 56 contraintes, y compris les cles etrangeres
--   - le RLS (17/17 tables) et les 34 politiques
--   - les 16 fonctions et procedures, avec SECURITY DEFINER et search_path
--   - les 4 triggers du schema public et les 2 triggers sur auth.users
--
-- CE QUE CE FICHIER NE CONTIENT PAS
--   - AUCUNE DONNEE (lignes de tables). Les donnees de production contiennent
--     des donnees personnelles (courriels, numeros de telephone, references de
--     paiement) et des jetons de session : les copier hors du projet n'est pas
--     necessaire pour verifier une restauration de SCHEMA, et l'ecrire sur disque
--     aurait cree un risque sans contrepartie.
--   - AUCUN SECRET : ni cle API, ni mot de passe de base, ni variable d'env.
--   - le contenu de auth.users (gere par Supabase Auth, pas par `public`).
--
-- LIMITE IMPORTANTE : ceci est une sauvegarde de STRUCTURE, pas une sauvegarde
-- complete. Une restauration complete (donnees comprises) exige un dump physique
-- ou un `pg_dump --data-only`, qui demandent le mot de passe de la base. Voir
-- la procedure documentee dans RAPPORT-SAUVERGARDE.md.
--
-- REJOUABLE : chaque instruction est idempotente autant que possible. Le fichier
-- est concu pour etre restaure dans une base VIDE et isolee, jamais en
-- production.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 0. PRE-REQUIS POUR UNE RESTAURATION ISOLER
-- -----------------------------------------------------------------------------
-- En production, `auth.users` et `auth.uid()` sont fournis par Supabase Auth.
-- Dans une base PostgreSQL nue, il faut les simuler pour que les cles etrangeres
-- et les politiques RLS puissent etre creees. Ce bloc est SANS EFFET si le
-- schema auth existe deja.
CREATE SCHEMA IF NOT EXISTS auth;

CREATE TABLE IF NOT EXISTS auth.users (
  id    uuid PRIMARY KEY,
  email text
);

-- Meme semantique que Supabase : le sujet vient de `request.jwt.claim.sub`
-- (SINGULIER). Poser `request.jwt.claims` laisse la valeur NULL.
CREATE OR REPLACE FUNCTION auth.uid()
RETURNS uuid
LANGUAGE sql
STABLE
AS $$
  SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;

-- Le schema `extensions` heberge gen_random_bytes (pgcrypto) en production.
CREATE SCHEMA IF NOT EXISTS extensions;
-- Sans cette extension, `open_admin_session` echouerait a l'execution.
-- En production elle est deja installee : ce bloc est alors sans effet.
CREATE EXTENSION IF NOT EXISTS pgcrypto SCHEMA extensions;

-- -----------------------------------------------------------------------------
-- 1. TABLES
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.admin_actions (
  id                 uuid NOT NULL DEFAULT gen_random_uuid(),
  admin_user_id      uuid,
  action_type        text NOT NULL,
  target_user_id     uuid,
  target_entity_type text,
  target_entity_id   uuid,
  details            jsonb DEFAULT '{}'::jsonb,
  created_at         timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.admin_sessions (
  id             uuid NOT NULL DEFAULT gen_random_uuid(),
  admin_user_id  uuid NOT NULL,
  session_token  text NOT NULL,
  ip_address     text,
  user_agent     text,
  last_activity  timestamptz NOT NULL DEFAULT now(),
  expires_at     timestamptz NOT NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  revoked_at     timestamptz
);

CREATE TABLE IF NOT EXISTS public.admin_whitelist (
  email      text NOT NULL,
  note       text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.announcements (
  id           uuid NOT NULL DEFAULT gen_random_uuid(),
  title        text NOT NULL,
  content      text NOT NULL,
  type         text NOT NULL DEFAULT 'info',
  is_active    boolean NOT NULL DEFAULT true,
  starts_at    timestamptz NOT NULL DEFAULT now(),
  ends_at      timestamptz,
  created_by   uuid,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  display_days smallint[]
);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id          uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id     uuid,
  action      text NOT NULL,
  entity_type text,
  entity_id   uuid,
  metadata    jsonb DEFAULT '{}'::jsonb,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.bookmakers (
  id            uuid NOT NULL DEFAULT gen_random_uuid(),
  name          text NOT NULL,
  technical_id  text NOT NULL,
  logo_url      text,
  is_active     boolean NOT NULL DEFAULT true,
  display_order integer NOT NULL DEFAULT 0,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.payment_providers (
  id                  uuid NOT NULL DEFAULT gen_random_uuid(),
  name                text NOT NULL,
  technical_id        text NOT NULL,
  is_active           boolean NOT NULL DEFAULT true,
  ussd_instructions   text,
  supports_deposit    boolean NOT NULL DEFAULT true,
  supports_withdrawal boolean NOT NULL DEFAULT true,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.payment_methods (
  id           uuid NOT NULL DEFAULT gen_random_uuid(),
  bookmaker_id uuid NOT NULL,
  provider_id  uuid NOT NULL,
  is_active    boolean NOT NULL DEFAULT true,
  min_amount   numeric(12,2) NOT NULL DEFAULT 0,
  max_amount   numeric(12,2) NOT NULL DEFAULT 0,
  fee_percent  numeric(5,4)  NOT NULL DEFAULT 0,
  fee_fixed    numeric(12,2) NOT NULL DEFAULT 0,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.payment_instructions (
  id               uuid NOT NULL DEFAULT gen_random_uuid(),
  provider_id      uuid NOT NULL,
  bookmaker_id     uuid,
  direction        text NOT NULL,
  ussd_code        text,
  merchant_number  text,
  merchant_name    text,
  requires_receipt boolean NOT NULL DEFAULT false,
  note             text,
  is_active        boolean NOT NULL DEFAULT true,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.platform_settings (
  id            uuid NOT NULL DEFAULT gen_random_uuid(),
  setting_key   text NOT NULL,
  setting_value jsonb NOT NULL DEFAULT '{}'::jsonb,
  description   text,
  is_public     boolean NOT NULL DEFAULT false,
  updated_by    uuid,
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.profiles (
  id         uuid NOT NULL,
  email      text NOT NULL,
  phone      text,
  public_id  text,
  is_active  boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.rate_limit_attempts (
  id           uuid NOT NULL DEFAULT gen_random_uuid(),
  email        text NOT NULL,
  attempt_type text NOT NULL DEFAULT 'login',
  created_at   timestamptz NOT NULL DEFAULT now(),
  ip_address   text
);

CREATE TABLE IF NOT EXISTS public.role_permissions (
  id         uuid NOT NULL DEFAULT gen_random_uuid(),
  role       text NOT NULL,
  permission text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.transactions (
  id                       uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id                  uuid NOT NULL,
  transaction_reference    text NOT NULL,
  transaction_type         text NOT NULL,
  bookmaker_id             uuid NOT NULL,
  bookmaker_account_id     text NOT NULL,
  amount                   numeric(12,2) NOT NULL,
  currency                 text NOT NULL DEFAULT 'XOF',
  payment_provider_id      uuid,
  phone_number             text NOT NULL,
  status                   text NOT NULL DEFAULT 'pending',
  assigned_agent_id        uuid,
  created_at               timestamptz NOT NULL DEFAULT now(),
  updated_at               timestamptz NOT NULL DEFAULT now(),
  withdrawal_city          text,
  withdrawal_point         text,
  bookmaker_otp_code       text,
  manual_payment_reference text,
  payment_proof_path       text
);

CREATE TABLE IF NOT EXISTS public.transaction_events (
  id             uuid NOT NULL DEFAULT gen_random_uuid(),
  transaction_id uuid NOT NULL,
  old_status     text,
  new_status     text NOT NULL,
  changed_by     uuid,
  changed_at     timestamptz NOT NULL DEFAULT now(),
  notes          text,
  metadata       jsonb DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS public.user_roles (
  id          uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL,
  role        text NOT NULL,
  assigned_by uuid,
  assigned_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.user_saved_numbers (
  id           uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL,
  phone_number text NOT NULL,
  provider_id  uuid,
  is_favorite  boolean NOT NULL DEFAULT false,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);

-- -----------------------------------------------------------------------------
-- 2. INDEX (claves primaires, unicite, index de performance)
-- -----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_admin_actions_action_type ON public.admin_actions USING btree (action_type);
CREATE INDEX IF NOT EXISTS idx_admin_actions_admin_user_id ON public.admin_actions USING btree (admin_user_id);
CREATE INDEX IF NOT EXISTS idx_admin_actions_created_at ON public.admin_actions USING btree (created_at);
CREATE INDEX IF NOT EXISTS idx_admin_actions_target_user_id ON public.admin_actions USING btree (target_user_id);

CREATE INDEX IF NOT EXISTS idx_admin_sessions_admin_user_id ON public.admin_sessions USING btree (admin_user_id);
CREATE INDEX IF NOT EXISTS idx_admin_sessions_expires_at ON public.admin_sessions USING btree (expires_at);
CREATE INDEX IF NOT EXISTS idx_admin_sessions_revoked_at ON public.admin_sessions USING btree (revoked_at);
CREATE INDEX IF NOT EXISTS idx_admin_sessions_token ON public.admin_sessions USING btree (session_token);

CREATE UNIQUE INDEX IF NOT EXISTS idx_admin_whitelist_lower_email ON public.admin_whitelist USING btree (lower(email));

CREATE INDEX IF NOT EXISTS idx_announcements_active ON public.announcements USING btree (is_active);
CREATE INDEX IF NOT EXISTS idx_announcements_dates ON public.announcements USING btree (starts_at, ends_at);

CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON public.audit_logs USING btree (action);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs USING btree (created_at);
CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id ON public.audit_logs USING btree (user_id);

CREATE INDEX IF NOT EXISTS idx_bookmakers_display_order ON public.bookmakers USING btree (display_order);
CREATE INDEX IF NOT EXISTS idx_bookmakers_is_active ON public.bookmakers USING btree (is_active);
CREATE INDEX IF NOT EXISTS idx_bookmakers_technical_id ON public.bookmakers USING btree (technical_id);

CREATE INDEX IF NOT EXISTS idx_payment_providers_is_active ON public.payment_providers USING btree (is_active);
CREATE INDEX IF NOT EXISTS idx_payment_providers_technical_id ON public.payment_providers USING btree (technical_id);

CREATE INDEX IF NOT EXISTS idx_payment_methods_active ON public.payment_methods USING btree (is_active);
CREATE INDEX IF NOT EXISTS idx_payment_methods_bookmaker ON public.payment_methods USING btree (bookmaker_id);
CREATE INDEX IF NOT EXISTS idx_payment_methods_provider ON public.payment_methods USING btree (provider_id);


CREATE INDEX IF NOT EXISTS idx_platform_settings_key ON public.platform_settings USING btree (setting_key);
CREATE INDEX IF NOT EXISTS idx_platform_settings_public ON public.platform_settings USING btree (is_public);

CREATE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles USING btree (email);
CREATE INDEX IF NOT EXISTS idx_profiles_public_id ON public.profiles USING btree (public_id);

CREATE INDEX IF NOT EXISTS idx_rate_limit_email_type_created ON public.rate_limit_attempts USING btree (email, attempt_type, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_role_permissions_role ON public.role_permissions USING btree (role);

CREATE INDEX IF NOT EXISTS idx_transactions_agent ON public.transactions USING btree (assigned_agent_id);
CREATE INDEX IF NOT EXISTS idx_transactions_bookmaker ON public.transactions USING btree (bookmaker_id);
CREATE INDEX IF NOT EXISTS idx_transactions_created_at ON public.transactions USING btree (created_at);
CREATE INDEX IF NOT EXISTS idx_transactions_provider ON public.transactions USING btree (payment_provider_id);
CREATE INDEX IF NOT EXISTS idx_transactions_reference ON public.transactions USING btree (transaction_reference);
CREATE INDEX IF NOT EXISTS idx_transactions_status ON public.transactions USING btree (status);
CREATE INDEX IF NOT EXISTS idx_transactions_type ON public.transactions USING btree (transaction_type);
CREATE INDEX IF NOT EXISTS idx_transactions_user_id ON public.transactions USING btree (user_id);

CREATE INDEX IF NOT EXISTS idx_transaction_events_changed_at ON public.transaction_events USING btree (changed_at);
CREATE INDEX IF NOT EXISTS idx_transaction_events_changed_by ON public.transaction_events USING btree (changed_by);
CREATE INDEX IF NOT EXISTS idx_transaction_events_transaction_id ON public.transaction_events USING btree (transaction_id);

CREATE INDEX IF NOT EXISTS idx_user_roles_role ON public.user_roles USING btree (role);
CREATE INDEX IF NOT EXISTS idx_user_roles_user_id ON public.user_roles USING btree (user_id);

CREATE INDEX IF NOT EXISTS idx_user_saved_numbers_favorite ON public.user_saved_numbers USING btree (user_id, is_favorite);
CREATE INDEX IF NOT EXISTS idx_user_saved_numbers_phone ON public.user_saved_numbers USING btree (phone_number);
CREATE INDEX IF NOT EXISTS idx_user_saved_numbers_user_id ON public.user_saved_numbers USING btree (user_id);

-- -----------------------------------------------------------------------------
-- 3bis. CLES PRIMAIRES ET CONTRAINTES D'UNICITE
-- -----------------------------------------------------------------------------
-- Ce sont de VRAIES contraintes, pas de simples index uniques : c'est ce que la
-- production possede, et l'ecart n'est pas cosmetique (une cle primaire impose
-- aussi NOT NULL et peut etre ciblee par une cle etrangere).

DO $$
BEGIN
  ALTER TABLE public.admin_actions ADD CONSTRAINT admin_actions_pkey PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.admin_sessions ADD CONSTRAINT admin_sessions_pkey PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.admin_sessions ADD CONSTRAINT admin_sessions_session_token_key UNIQUE (session_token);
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.admin_whitelist ADD CONSTRAINT admin_whitelist_pkey PRIMARY KEY (email);
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.announcements ADD CONSTRAINT announcements_pkey PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.audit_logs ADD CONSTRAINT audit_logs_pkey PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.bookmakers ADD CONSTRAINT bookmakers_pkey PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.bookmakers ADD CONSTRAINT bookmakers_technical_id_key UNIQUE (technical_id);
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.payment_instructions ADD CONSTRAINT payment_instructions_pkey PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.payment_instructions ADD CONSTRAINT payment_instructions_provider_id_bookmaker_id_direction_key UNIQUE (provider_id, bookmaker_id, direction);
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.payment_methods ADD CONSTRAINT payment_methods_bookmaker_id_provider_id_key UNIQUE (bookmaker_id, provider_id);
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.payment_methods ADD CONSTRAINT payment_methods_pkey PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.payment_providers ADD CONSTRAINT payment_providers_pkey PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.payment_providers ADD CONSTRAINT payment_providers_technical_id_key UNIQUE (technical_id);
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.platform_settings ADD CONSTRAINT platform_settings_pkey PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.platform_settings ADD CONSTRAINT platform_settings_setting_key_key UNIQUE (setting_key);
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.profiles ADD CONSTRAINT profiles_pkey PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.profiles ADD CONSTRAINT profiles_public_id_key UNIQUE (public_id);
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.rate_limit_attempts ADD CONSTRAINT rate_limit_attempts_pkey PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.role_permissions ADD CONSTRAINT role_permissions_pkey PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.role_permissions ADD CONSTRAINT role_permissions_role_permission_key UNIQUE (role, permission);
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.transaction_events ADD CONSTRAINT transaction_events_pkey PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.transactions ADD CONSTRAINT transactions_pkey PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.transactions ADD CONSTRAINT transactions_transaction_reference_key UNIQUE (transaction_reference);
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.user_roles ADD CONSTRAINT user_roles_pkey PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.user_roles ADD CONSTRAINT user_roles_user_id_role_key UNIQUE (user_id, role);
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.user_saved_numbers ADD CONSTRAINT user_saved_numbers_pkey PRIMARY KEY (id);
EXCEPTION WHEN duplicate_object OR duplicate_table THEN NULL; END $$;


-- -----------------------------------------------------------------------------
-- 3. CONTRAINTES D'INTEGRITE (CHECK, puis CLES ETRANGERES)
-- -----------------------------------------------------------------------------
DO $$
BEGIN
  ALTER TABLE public.announcements ADD CONSTRAINT announcements_type_check
    CHECK (type = ANY (ARRAY['info','warning','error','success','marquee']));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.payment_instructions ADD CONSTRAINT payment_instructions_direction_check
    CHECK (direction = ANY (ARRAY['deposit','withdrawal']));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.role_permissions ADD CONSTRAINT role_permissions_role_check
    CHECK (role = ANY (ARRAY['super_admin','admin','agent','moderator','user']));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.user_roles ADD CONSTRAINT user_roles_role_check
    CHECK (role = ANY (ARRAY['super_admin','admin','agent','moderator','user']));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.transactions ADD CONSTRAINT transactions_amount_check CHECK (amount > 0);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.transactions ADD CONSTRAINT transactions_status_check
    CHECK (status = ANY (ARRAY['pending','processing','awaiting_user_action','completed','rejected','cancelled']));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.transactions ADD CONSTRAINT transactions_transaction_type_check
    CHECK (transaction_type = ANY (ARRAY['deposit','withdrawal']));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Cles etrangeres vers auth.users (comportement ON DELETE identique a la prod).
DO $$
BEGIN
  ALTER TABLE public.profiles ADD CONSTRAINT profiles_id_fkey
    FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.user_roles ADD CONSTRAINT user_roles_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.user_roles ADD CONSTRAINT user_roles_assigned_by_fkey
    FOREIGN KEY (assigned_by) REFERENCES auth.users(id);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.transactions ADD CONSTRAINT transactions_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.transactions ADD CONSTRAINT transactions_assigned_agent_id_fkey
    FOREIGN KEY (assigned_agent_id) REFERENCES auth.users(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.transactions ADD CONSTRAINT transactions_bookmaker_id_fkey
    FOREIGN KEY (bookmaker_id) REFERENCES public.bookmakers(id) ON DELETE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.transactions ADD CONSTRAINT transactions_payment_provider_id_fkey
    FOREIGN KEY (payment_provider_id) REFERENCES public.payment_providers(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.transaction_events ADD CONSTRAINT transaction_events_transaction_id_fkey
    FOREIGN KEY (transaction_id) REFERENCES public.transactions(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.transaction_events ADD CONSTRAINT transaction_events_changed_by_fkey
    FOREIGN KEY (changed_by) REFERENCES auth.users(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.admin_actions ADD CONSTRAINT admin_actions_admin_user_id_fkey
    FOREIGN KEY (admin_user_id) REFERENCES auth.users(id) ON DELETE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.admin_actions ADD CONSTRAINT admin_actions_target_user_id_fkey
    FOREIGN KEY (target_user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.admin_sessions ADD CONSTRAINT admin_sessions_admin_user_id_fkey
    FOREIGN KEY (admin_user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.announcements ADD CONSTRAINT announcements_created_by_fkey
    FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.audit_logs ADD CONSTRAINT audit_logs_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.platform_settings ADD CONSTRAINT platform_settings_updated_by_fkey
    FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.payment_methods ADD CONSTRAINT payment_methods_bookmaker_id_fkey
    FOREIGN KEY (bookmaker_id) REFERENCES public.bookmakers(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.payment_methods ADD CONSTRAINT payment_methods_provider_id_fkey
    FOREIGN KEY (provider_id) REFERENCES public.payment_providers(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.payment_instructions ADD CONSTRAINT payment_instructions_provider_id_fkey
    FOREIGN KEY (provider_id) REFERENCES public.payment_providers(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.payment_instructions ADD CONSTRAINT payment_instructions_bookmaker_id_fkey
    FOREIGN KEY (bookmaker_id) REFERENCES public.bookmakers(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.user_saved_numbers ADD CONSTRAINT user_saved_numbers_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$
BEGIN
  ALTER TABLE public.user_saved_numbers ADD CONSTRAINT user_saved_numbers_provider_id_fkey
    FOREIGN KEY (provider_id) REFERENCES public.payment_providers(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- -----------------------------------------------------------------------------
-- 4. FONCTIONS (SECURITY DEFINER + search_path figé, comme en production)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.has_role(p_user_id uuid, p_role text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp' AS $$
DECLARE v_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO v_count FROM public.user_roles
   WHERE user_id = p_user_id AND role = p_role;
  RETURN v_count > 0;
END; $$;

CREATE OR REPLACE FUNCTION public.is_admin_or_super_admin()
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp' AS $$
BEGIN
  RETURN public.has_role(auth.uid(), 'admin') OR public.has_role(auth.uid(), 'super_admin');
END; $$;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp' AS $$
BEGIN
  RETURN public.has_role(auth.uid(), 'super_admin');
END; $$;

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public','pg_temp' AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END; $$;

CREATE OR REPLACE FUNCTION public.admin_whitelist_normalize()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.email := lower(trim(NEW.email));
  RETURN NEW;
END; $$;

CREATE OR REPLACE FUNCTION public.assert_super_admin_present()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp' AS $$
DECLARE v_count integer;
BEGIN
  SELECT count(*) INTO v_count FROM public.user_roles WHERE role = 'super_admin';
  IF v_count < 1 THEN
    RAISE EXCEPTION 'LAST_SUPER_ADMIN: la plateforme doit conserver au moins un super administrateur'
      USING ERRCODE = '23514',
            HINT = 'Promouvoir un autre compte en super_admin avant de retirer le dernier.';
  END IF;
  RETURN NULL;
END; $$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp' AS $$
BEGIN
  INSERT INTO public.profiles (id, email, is_active, created_at, updated_at)
  VALUES (NEW.id, NEW.email, true, now(), now());
  RETURN NEW;
END; $$;

CREATE OR REPLACE FUNCTION public.grant_whitelisted_admin_role()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp' AS $$
DECLARE v_whitelisted boolean;
BEGIN
  SELECT EXISTS (SELECT 1 FROM public.admin_whitelist w
                  WHERE lower(w.email) = lower(NEW.email)) INTO v_whitelisted;
  IF v_whitelisted THEN
    INSERT INTO public.user_roles (user_id, role, assigned_by, assigned_at)
    VALUES (NEW.id, 'super_admin', NULL, now())
    ON CONFLICT (user_id, role) DO NOTHING;
  END IF;
  RETURN NEW;
END; $$;

CREATE OR REPLACE FUNCTION public.audit_automatic_super_admin_grant()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp' AS $$
BEGIN
  IF NEW.role = 'super_admin' AND NEW.assigned_by IS NULL THEN
    INSERT INTO public.admin_actions (
      admin_user_id, action_type, target_user_id, target_entity_type, target_entity_id, details)
    VALUES (NULL, 'assign_role_automatic', NEW.user_id, 'user_roles', NEW.id,
      jsonb_build_object('role', NEW.role, 'source', 'whitelist_trigger',
                         'automatic', true, 'assigned_by', NEW.assigned_by));
  END IF;
  RETURN NULL;
END; $$;

CREATE OR REPLACE FUNCTION public.log_admin_action(
  p_admin_user_id uuid, p_action_type text, p_target_user_id uuid DEFAULT NULL::uuid,
  p_target_entity_type text DEFAULT NULL::text, p_target_entity_id uuid DEFAULT NULL::uuid,
  p_details jsonb DEFAULT '{}'::jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp' AS $$
DECLARE v_action_id UUID;
BEGIN
  INSERT INTO admin_actions (admin_user_id, action_type, target_user_id,
    target_entity_type, target_entity_id, details, created_at)
  VALUES (p_admin_user_id, p_action_type, p_target_user_id, p_target_entity_type,
    p_target_entity_id, p_details, now())
  RETURNING id INTO v_action_id;
  RETURN v_action_id;
END; $$;

-- ATTENTION : cette fonction n'est PAS la version corrigee 018. C'est la version
-- actuellement en PRODUCTION (sans garde SAME_STATUS). Elle est reproduite telle
-- quelle pour que la sauvegarde soit fidele a la production.
CREATE OR REPLACE FUNCTION public.process_transaction_atomic(
  p_transaction_id uuid, p_new_status text, p_agent_id uuid, p_notes text DEFAULT NULL::text)
RETURNS TABLE(success boolean, error_code text, error_message text,
              transaction_id uuid, old_status text, new_status text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp' AS $function$
DECLARE
  v_auth_uid UUID; v_current_status TEXT; v_assigned_agent_id UUID;
BEGIN
  v_auth_uid := auth.uid();
  IF v_auth_uid IS NOT NULL AND v_auth_uid != p_agent_id THEN
    RETURN QUERY SELECT false, 'IDENTITY_MISMATCH', 'Invalid agent identity.', NULL, NULL, NULL;
  END IF;
  SELECT status, assigned_agent_id INTO v_current_status, v_assigned_agent_id
    FROM public.transactions WHERE id = p_transaction_id FOR UPDATE;
  IF v_current_status IS NULL THEN
    RETURN QUERY SELECT false, 'NOT_FOUND', 'Transaction not found.', NULL, NULL, NULL;
  END IF;
  IF v_current_status IN ('completed', 'rejected', 'cancelled') THEN
    RETURN QUERY SELECT false, 'ALREADY_PROCESSED', 'Transaction already processed.',
      p_transaction_id, v_current_status, v_current_status;
  END IF;
  IF p_new_status NOT IN ('processing', 'completed', 'rejected', 'cancelled') THEN
    RETURN QUERY SELECT false, 'INVALID_STATUS', 'Invalid status.',
      p_transaction_id, v_current_status, v_current_status;
  END IF;
  UPDATE public.transactions
     SET status = p_new_status,
         assigned_agent_id = CASE WHEN p_new_status = 'processing' THEN p_agent_id
                                  ELSE v_assigned_agent_id END,
         updated_at = now()
   WHERE id = p_transaction_id
  RETURNING id, status INTO transaction_id, new_status;
  INSERT INTO public.transaction_events (transaction_id, old_status, new_status, changed_by, notes, metadata)
  VALUES (p_transaction_id, v_current_status, p_new_status, p_agent_id, p_notes,
    jsonb_build_object('source', 'agent', 'action', p_new_status, 'atomic', true));
  RETURN QUERY SELECT true, NULL, NULL, p_transaction_id, v_current_status, p_new_status;
END; $function$;

CREATE OR REPLACE FUNCTION public.revoke_user_role_atomic(
  p_target_user_id uuid, p_role text, p_revoked_by uuid)
RETURNS TABLE(success boolean, error_code text, error_message text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp' AS $function$
DECLARE
  v_auth_uid UUID; v_caller_is_super BOOLEAN := false; v_caller_is_admin BOOLEAN := false;
  v_caller_active BOOLEAN := false; v_target_has_super BOOLEAN := false;
  v_super_admin_count INTEGER := 0; v_role_row_id UUID; v_sessions_revoked INTEGER := 0;
  v_elevated_lost BOOLEAN := false; v_deleted INTEGER := 0;
BEGIN
  v_auth_uid := auth.uid();
  IF v_auth_uid IS NOT NULL AND v_auth_uid <> p_revoked_by THEN
    RETURN QUERY SELECT false, 'IDENTITY_MISMATCH'::TEXT, 'Identifiant appelant invalide.'::TEXT; RETURN;
  END IF;
  IF p_target_user_id IS NULL OR p_revoked_by IS NULL THEN
    RETURN QUERY SELECT false, 'INVALID_ARGUMENT'::TEXT, 'Cible ou appelant manquant.'::TEXT; RETURN;
  END IF;
  IF p_role IS NULL OR p_role NOT IN ('super_admin','admin','agent','moderator','user') THEN
    RETURN QUERY SELECT false, 'INVALID_ROLE'::TEXT, 'Role inconnu ou non autorise.'::TEXT; RETURN;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext('jaspay:revoke_user_role_atomic'));
  SELECT COALESCE(bool_or(role='super_admin'),false), COALESCE(bool_or(role='admin'),false)
    INTO v_caller_is_super, v_caller_is_admin FROM public.user_roles WHERE user_id = p_revoked_by;
  IF NOT v_caller_is_super AND NOT v_caller_is_admin THEN
    RETURN QUERY SELECT false, 'INSUFFICIENT_ROLE'::TEXT, 'Appelant sans role administrateur.'::TEXT; RETURN;
  END IF;
  SELECT COALESCE(is_active,false) INTO v_caller_active FROM public.profiles WHERE id = p_revoked_by;
  IF NOT COALESCE(v_caller_active,false) THEN
    RETURN QUERY SELECT false, 'CALLER_INACTIVE'::TEXT, 'Compte appelant suspendu ou inactif.'::TEXT; RETURN;
  END IF;
  IF p_role = 'super_admin' THEN
    PERFORM id FROM public.user_roles WHERE role='super_admin' ORDER BY user_id FOR UPDATE;
  END IF;
  SELECT COALESCE(bool_or(role='super_admin'),false) INTO v_target_has_super
    FROM public.user_roles WHERE user_id = p_target_user_id;
  IF v_target_has_super AND NOT v_caller_is_super THEN
    RETURN QUERY SELECT false, 'CANNOT_REVOKE_SUPER_ADMIN'::TEXT, 'Seul un super administrateur peut modifier les roles dun super administrateur.'::TEXT; RETURN;
  END IF;
  IF p_role IN ('admin','super_admin') AND NOT v_caller_is_super THEN
    RETURN QUERY SELECT false, 'INSUFFICIENT_ROLE'::TEXT, 'Seul un super administrateur peut retirer le role ' || p_role || '.'::TEXT; RETURN;
  END IF;
  IF p_role = 'super_admin' AND v_target_has_super THEN
    SELECT count(*) INTO v_super_admin_count FROM public.user_roles WHERE role='super_admin';
    IF v_super_admin_count <= 1 THEN
      RETURN QUERY SELECT false, 'LAST_SUPER_ADMIN'::TEXT, 'Impossible de revoquer le dernier super administrateur de la plateforme.'::TEXT; RETURN;
    END IF;
    IF p_target_user_id = p_revoked_by THEN
      RETURN QUERY SELECT false, 'SELF_REVOKE_SUPER_ADMIN'::TEXT, 'Auto-revocation du role super_admin interdite.'::TEXT; RETURN;
    END IF;
  END IF;
  SELECT id INTO v_role_row_id FROM public.user_roles WHERE user_id=p_target_user_id AND role=p_role;
  IF v_role_row_id IS NULL THEN
    RETURN QUERY SELECT false, 'ROLE_NOT_FOUND'::TEXT, 'L utilisateur ne possede pas ce role.'::TEXT; RETURN;
  END IF;
  DELETE FROM public.user_roles WHERE id = v_role_row_id;
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  IF v_deleted <> 1 THEN
    RETURN QUERY SELECT false, 'ROLE_NOT_FOUND'::TEXT, 'Le role a disparu entre la verification et la suppression.'::TEXT; RETURN;
  END IF;
  SELECT NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id=p_target_user_id AND role IN ('admin','super_admin')) INTO v_elevated_lost;
  IF v_elevated_lost THEN
    UPDATE public.admin_sessions SET revoked_at = now() WHERE admin_user_id=p_target_user_id AND revoked_at IS NULL;
    GET DIAGNOSTICS v_sessions_revoked = ROW_COUNT;
  END IF;
  INSERT INTO public.admin_actions (admin_user_id, action_type, target_user_id, target_entity_type, target_entity_id, details)
  VALUES (p_revoked_by, 'revoke_role', p_target_user_id, 'user_roles', v_role_row_id,
          jsonb_build_object('role',p_role,'revoked_by',p_revoked_by,'sessions_revoked',v_sessions_revoked,'elevated_rights_lost',v_elevated_lost,'atomic',true));
  RETURN QUERY SELECT true, NULL::TEXT, NULL::TEXT;
END; $function$;

CREATE OR REPLACE FUNCTION public.open_admin_session(
  p_admin_user_id uuid, p_ttl_hours integer DEFAULT 24,
  p_ip_address text DEFAULT NULL::text, p_user_agent text DEFAULT NULL::text)
RETURNS TABLE(session_id uuid, expires_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','extensions','pg_temp' AS $function$
DECLARE
  v_has_admin_role boolean; v_session_id uuid; v_expires_at timestamptz;
BEGIN
  SELECT EXISTS (SELECT 1 FROM public.user_roles r
                  WHERE r.user_id = p_admin_user_id
                    AND r.role IN ('super_admin','admin')) INTO v_has_admin_role;
  IF NOT v_has_admin_role THEN
    RAISE EXCEPTION 'ACCES_REFUSE: role administrateur requis' USING ERRCODE = '42501';
  END IF;
  v_expires_at := now() + make_interval(hours => greatest(coalesce(p_ttl_hours,24),1));
  INSERT INTO public.admin_sessions (admin_user_id, session_token, ip_address, user_agent, last_activity, expires_at)
  VALUES (p_admin_user_id, encode(extensions.gen_random_bytes(32),'hex'), p_ip_address, p_user_agent, now(), v_expires_at)
  RETURNING id INTO v_session_id;
  RETURN QUERY SELECT v_session_id, v_expires_at;
END; $function$;

-- Procedures : type de routine DIFFERENT d'une fonction portant le meme nom.
CREATE OR REPLACE PROCEDURE public.assign_user_role(
  IN p_target_user_id uuid, IN p_role text, IN p_assigned_by uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp' AS $$
BEGIN
  IF NOT (public.has_role(p_assigned_by,'admin') OR public.has_role(p_assigned_by,'super_admin')) THEN
    RAISE EXCEPTION 'Seuls les administrateurs peuvent attribuer des rôles.';
  END IF;
  IF p_role = 'super_admin' AND NOT public.has_role(p_assigned_by,'super_admin') THEN
    RAISE EXCEPTION 'Seul un super administrateur peut attribuer le rôle super_admin.';
  END IF;
  INSERT INTO public.user_roles (user_id, role, assigned_by, assigned_at)
  VALUES (p_target_user_id, p_role, p_assigned_by, now())
  ON CONFLICT (user_id, role) DO NOTHING;
  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, metadata, created_at)
  VALUES (p_assigned_by, 'ASSIGN_ROLE', 'user_roles', p_target_user_id,
          jsonb_build_object('role', p_role, 'assigned_by', p_assigned_by), now());
END; $$;

CREATE OR REPLACE PROCEDURE public.create_first_super_admin(IN p_email text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp' AS $$
DECLARE v_user_id UUID; v_existing_super_admin INTEGER;
BEGIN
  SELECT COUNT(*) INTO v_existing_super_admin FROM public.user_roles WHERE role = 'super_admin';
  IF v_existing_super_admin > 0 THEN
    RAISE EXCEPTION 'Un super administrateur existe déjà. Cette procédure ne peut être appelée qu''une seule fois.';
  END IF;
  SELECT id INTO v_user_id FROM auth.users WHERE email = p_email;
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Aucun utilisateur trouvé avec cet email : %', p_email;
  END IF;
  INSERT INTO public.user_roles (user_id, role, assigned_by, assigned_at)
  VALUES (v_user_id, 'super_admin', v_user_id, now())
  ON CONFLICT (user_id, role) DO NOTHING;
  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, metadata, created_at)
  VALUES (v_user_id, 'CREATE_FIRST_SUPER_ADMIN', 'user_roles', v_user_id,
          jsonb_build_object('email', p_email, 'role', 'super_admin'), now());
  RAISE NOTICE 'Super administrateur créé avec succès pour % (ID: %)', p_email, v_user_id;
END; $$;

CREATE OR REPLACE PROCEDURE public.create_first_super_admin()
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','pg_temp' AS $$
DECLARE v_existing_super_admin INTEGER;
BEGIN
  -- Vérifier qu'aucun super_admin n'existe déjà
  SELECT COUNT(*) INTO v_existing_super_admin
  FROM public.user_roles
  WHERE role = 'super_admin';

  IF v_existing_super_admin > 0 THEN
    RAISE EXCEPTION 'Un super administrateur existe déjà. Cette procédure ne peut être appelée qu''une seule fois.';
  END IF;

  -- L'utilisateur courant (auth.uid()) devient super_admin
  INSERT INTO public.user_roles (user_id, role, assigned_by, assigned_at)
  VALUES (auth.uid(), 'super_admin', auth.uid(), now())
  ON CONFLICT (user_id, role) DO NOTHING;

  -- Journaliser l'action
  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, metadata, created_at)
  VALUES (auth.uid(), 'CREATE_FIRST_SUPER_ADMIN', 'user_roles', auth.uid(),
          jsonb_build_object('action', 'create_first_super_admin', 'role', 'super_admin'), now());

  RAISE NOTICE 'Super administrateur créé avec succès pour l utilisateur %', auth.uid();
END; $$;

-- -----------------------------------------------------------------------------
-- 5. RLS ET POLITIQUES
-- -----------------------------------------------------------------------------
ALTER TABLE public.admin_actions       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_sessions      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_whitelist     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bookmakers          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_instructions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_methods     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_providers   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_settings   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rate_limit_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_permissions    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transaction_events  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_saved_numbers  ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Aucune écriture directe sur admin_actions depuis le client" ON public.admin_actions;
CREATE POLICY "Aucune écriture directe sur admin_actions depuis le client" ON public.admin_actions
  FOR ALL TO authenticated USING (false) WITH CHECK (false);
DROP POLICY IF EXISTS "Les administrateurs lisent les actions admin" ON public.admin_actions;
CREATE POLICY "Les administrateurs lisent les actions admin" ON public.admin_actions
  FOR SELECT TO authenticated USING (is_admin_or_super_admin());

DROP POLICY IF EXISTS "Aucune écriture directe sur admin_sessions depuis le client" ON public.admin_sessions;
CREATE POLICY "Aucune écriture directe sur admin_sessions depuis le client" ON public.admin_sessions
  FOR ALL TO authenticated USING (false) WITH CHECK (false);
DROP POLICY IF EXISTS "Super admin lit toutes les sessions admin" ON public.admin_sessions;
CREATE POLICY "Super admin lit toutes les sessions admin" ON public.admin_sessions
  FOR SELECT TO authenticated USING (is_super_admin());
DROP POLICY IF EXISTS "Utilisateur lit ses propres sessions admin" ON public.admin_sessions;
CREATE POLICY "Utilisateur lit ses propres sessions admin" ON public.admin_sessions
  FOR SELECT TO authenticated USING (auth.uid() = admin_user_id);

DROP POLICY IF EXISTS "Aucune écriture directe sur announcements depuis le client" ON public.announcements;
CREATE POLICY "Aucune écriture directe sur announcements depuis le client" ON public.announcements
  FOR ALL TO authenticated USING (false) WITH CHECK (false);
DROP POLICY IF EXISTS "Lecture des annonces actives" ON public.announcements;
CREATE POLICY "Lecture des annonces actives" ON public.announcements FOR SELECT TO authenticated
  USING (is_active = true AND (starts_at IS NULL OR starts_at <= now()) AND (ends_at IS NULL OR ends_at >= now()));

DROP POLICY IF EXISTS "Les administrateurs lisent les journaux d'audit" ON public.audit_logs;
CREATE POLICY "Les administrateurs lisent les journaux d'audit" ON public.audit_logs
  FOR SELECT TO authenticated USING (is_admin_or_super_admin());

DROP POLICY IF EXISTS "Lecture des bookmakers actifs" ON public.bookmakers;
CREATE POLICY "Lecture des bookmakers actifs" ON public.bookmakers
  FOR SELECT TO authenticated USING (is_active = true);

DROP POLICY IF EXISTS payment_instructions_read ON public.payment_instructions;
CREATE POLICY payment_instructions_read ON public.payment_instructions
  FOR SELECT TO authenticated USING (is_active = true);

DROP POLICY IF EXISTS "Lecture des méthodes de paiement actives" ON public.payment_methods;
CREATE POLICY "Lecture des méthodes de paiement actives" ON public.payment_methods
  FOR SELECT TO authenticated USING (is_active = true);

DROP POLICY IF EXISTS "Lecture des opérateurs de paiement actifs" ON public.payment_providers;
CREATE POLICY "Lecture des opérateurs de paiement actifs" ON public.payment_providers
  FOR SELECT TO authenticated USING (is_active = true);

DROP POLICY IF EXISTS "Aucune écriture directe sur platform_settings depuis le client" ON public.platform_settings;
CREATE POLICY "Aucune écriture directe sur platform_settings depuis le client" ON public.platform_settings
  FOR ALL TO authenticated USING (false) WITH CHECK (false);
DROP POLICY IF EXISTS "Lecture des paramètres publics" ON public.platform_settings;
CREATE POLICY "Lecture des paramètres publics" ON public.platform_settings
  FOR SELECT TO authenticated USING (is_public = true);
DROP POLICY IF EXISTS "Les administrateurs lisent tous les paramètres" ON public.platform_settings;
CREATE POLICY "Les administrateurs lisent tous les paramètres" ON public.platform_settings
  FOR SELECT TO authenticated USING (is_admin_or_super_admin() OR has_role(auth.uid(),'moderator'));

DROP POLICY IF EXISTS "Aucun delete sur profiles depuis le client" ON public.profiles;
CREATE POLICY "Aucun delete sur profiles depuis le client" ON public.profiles
  FOR DELETE TO authenticated USING (false);
DROP POLICY IF EXISTS "Aucun insert direct sur profiles depuis le client" ON public.profiles;
CREATE POLICY "Aucun insert direct sur profiles depuis le client" ON public.profiles
  FOR INSERT TO authenticated WITH CHECK (false);
DROP POLICY IF EXISTS "Les administrateurs lisent tous les profils" ON public.profiles;
CREATE POLICY "Les administrateurs lisent tous les profils" ON public.profiles
  FOR SELECT TO authenticated USING (is_admin_or_super_admin());
DROP POLICY IF EXISTS "Les administrateurs modifient les profils utilisateurs" ON public.profiles;
CREATE POLICY "Les administrateurs modifient les profils utilisateurs" ON public.profiles
  FOR UPDATE TO authenticated USING (is_admin_or_super_admin()) WITH CHECK (is_admin_or_super_admin());
DROP POLICY IF EXISTS "Les utilisateurs lisent leur propre profil" ON public.profiles;
CREATE POLICY "Les utilisateurs lisent leur propre profil" ON public.profiles
  FOR SELECT TO authenticated USING (auth.uid() = id);
-- Politique reproduite a l'identique : elle empeche un utilisateur de changer
-- son propre `is_active`, en comparant avec la valeur stockee.
DROP POLICY IF EXISTS "Les utilisateurs mettent à jour leurs propres coordonnées" ON public.profiles;
CREATE POLICY "Les utilisateurs mettent à jour leurs propres coordonnées" ON public.profiles
  FOR UPDATE TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id AND NOT (is_active IS DISTINCT FROM
    (SELECT profiles_1.is_active FROM profiles profiles_1 WHERE profiles_1.id = auth.uid())));

DROP POLICY IF EXISTS "Lecture des permissions par tous les authentifiés" ON public.role_permissions;
CREATE POLICY "Lecture des permissions par tous les authentifiés" ON public.role_permissions
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Aucune écriture directe sur transaction_events depuis le client" ON public.transaction_events;
CREATE POLICY "Aucune écriture directe sur transaction_events depuis le client" ON public.transaction_events
  FOR ALL TO authenticated USING (false) WITH CHECK (false);
DROP POLICY IF EXISTS "Utilisateur lit les événements de ses propres transactions" ON public.transaction_events;
CREATE POLICY "Utilisateur lit les événements de ses propres transactions" ON public.transaction_events
  FOR SELECT TO authenticated USING (EXISTS (
    SELECT 1 FROM transactions t
     WHERE t.id = transaction_events.transaction_id AND t.user_id = auth.uid()));

DROP POLICY IF EXISTS "Aucun delete sur transactions depuis le client" ON public.transactions;
CREATE POLICY "Aucun delete sur transactions depuis le client" ON public.transactions
  FOR DELETE TO authenticated USING (false);
DROP POLICY IF EXISTS "Aucune mise à jour directe de transactions depuis le client" ON public.transactions;
CREATE POLICY "Aucune mise à jour directe de transactions depuis le client" ON public.transactions
  FOR UPDATE TO authenticated USING (false);
DROP POLICY IF EXISTS "Utilisateur lit ses propres transactions" ON public.transactions;
CREATE POLICY "Utilisateur lit ses propres transactions" ON public.transactions
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Aucune écriture directe sur user_roles depuis le client" ON public.user_roles;
CREATE POLICY "Aucune écriture directe sur user_roles depuis le client" ON public.user_roles
  FOR ALL TO authenticated USING (false) WITH CHECK (false);
DROP POLICY IF EXISTS "Les administrateurs lisent tous les rôles" ON public.user_roles;
CREATE POLICY "Les administrateurs lisent tous les rôles" ON public.user_roles
  FOR SELECT TO authenticated USING (is_admin_or_super_admin());
DROP POLICY IF EXISTS "Les utilisateurs lisent leurs propres rôles" ON public.user_roles;
CREATE POLICY "Les utilisateurs lisent leurs propres rôles" ON public.user_roles
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Utilisateur insère ses propres numéros enregistrés" ON public.user_saved_numbers;
CREATE POLICY "Utilisateur insère ses propres numéros enregistrés" ON public.user_saved_numbers
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "Utilisateur lit ses propres numéros enregistrés" ON public.user_saved_numbers;
CREATE POLICY "Utilisateur lit ses propres numéros enregistrés" ON public.user_saved_numbers
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
DROP POLICY IF EXISTS "Utilisateur met à jour ses propres numéros enregistrés" ON public.user_saved_numbers;
CREATE POLICY "Utilisateur met à jour ses propres numéros enregistrés" ON public.user_saved_numbers
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS "Utilisateur supprime ses propres numéros enregistrés" ON public.user_saved_numbers;
CREATE POLICY "Utilisateur supprime ses propres numéros enregistrés" ON public.user_saved_numbers
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

-- -----------------------------------------------------------------------------
-- 6. PRIVILEGES DE TABLE (etat de production, y compris ses defauts)
-- -----------------------------------------------------------------------------
-- Etat releve en production : 15 tables sur 17 accordent arwdDxtm a `anon`.
-- Ce n'est pas une fuite en soi — le RLS est actif sur 17/17 tables et filtre
-- les lignes — mais c'est un privilege plus large que necessaire. Il est
-- reproduit ici pour que la restauration soit fidele, PAS comme un modele.
GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated, service_role;

-- Retablissement EXACT des 3 exceptions relevees en production. Un GRANT global
-- seul ne suffit pas : il accorde a `anon` la lecture de `admin_whitelist`, qui
-- contient des adresses de courriel d'administrateurs. L'ACL de production est
-- plus restrictive sur ces trois tables, et la sauvegarde doit l'etre aussi.
REVOKE ALL ON public.transactions       FROM anon;
REVOKE ALL ON public.transaction_events FROM anon;
REVOKE ALL ON public.admin_whitelist    FROM anon, authenticated;

-- -----------------------------------------------------------------------------
-- 7. TRIGGERS
-- -----------------------------------------------------------------------------
CREATE OR REPLACE TRIGGER trg_admin_whitelist_normalize
  BEFORE INSERT OR UPDATE ON public.admin_whitelist
  FOR EACH ROW EXECUTE FUNCTION admin_whitelist_normalize();

CREATE OR REPLACE TRIGGER update_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE CONSTRAINT TRIGGER trg_assert_super_admin_present
  AFTER INSERT OR DELETE OR UPDATE ON public.user_roles
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION assert_super_admin_present();

CREATE OR REPLACE TRIGGER trg_audit_automatic_super_admin_grant
  AFTER INSERT ON public.user_roles
  FOR EACH ROW EXECUTE FUNCTION audit_automatic_super_admin_grant();

-- Triggers sur auth.users (creation du profil + promotion par liste blanche).
CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();

CREATE OR REPLACE TRIGGER on_auth_user_whitelisted_admin
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION grant_whitelisted_admin_role();

COMMIT;
