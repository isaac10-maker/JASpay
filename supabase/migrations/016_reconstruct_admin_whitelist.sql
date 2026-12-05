-- =============================================================================
-- JASpay — Migration 016 : reconstruire public.admin_whitelist
-- =============================================================================
--
-- ETAT DE CE FICHIER : proposition soumise a revue.
--   * N'A PAS ETE APPLIQUEE EN PRODUCTION.
--   * Aucune donnee, aucun privilege, aucun secret modifie en production.
--
-- OBJET
--
--   `public.admin_whitelist` porte les adresses email autorisees a recevoir
--   automatiquement le role super_admin a l inscription. Elle existe en
--   production mais n'est creee par AUCUNE migration : seul un script manuel,
--   `supabase/scripts/admin_whitelist.sql`, la definissait. Une base
--   reconstruite depuis les migrations seules perdrait ce controle.
--
--   Cette migration rend la STRUCTURE reconstructible. Elle ne cree AUCUNE
--   ligne et n'ecrit AUCUNE adresse email : la liste blanche est une donnee
--   d'exploitation sensible, restauree separement et jamais versionnee.
--
-- STRUCTURE : RELEVEE, PAS DEDUITE
--
--   Relevé en lecture seule sur la base de production le 2026-12-05 :
--     - 3 colonnes : email (text, NOT NULL, cle primaire), note (text),
--       created_at (timestamptz NOT NULL DEFAULT now()) ;
--     - 1 cle primaire sur email ;
--     - 1 index unique supplementaire sur lower(email) ;
--     - 1 trigger BEFORE INSERT OR UPDATE : trg_admin_whitelist_normalize ;
--     - RLS activee, AUCUNE politique ;
--     - privileges : postgres et service_role en complet, rien pour anon ni
--       pour authenticated.
--   Chaque element vient de ce releve.
--
--   ATTENTION — l'index unique sur lower(email) est indispensable : sans lui,
--   deux inscriptions « Admin@x.com » et « admin@x.com » coexisteraient tant
--   que le trigger de normalisation n'a pas tourne. Il est reproduit ici.
--
-- CE QUE CETTE MIGRATION NE FAIT PAS
--
--   * Aucune suppression ni remplacement de table existante.
--   * Aucun octroi a anon ni a authenticated : la table doit rester illisible
--     par les clients, seule la fonction SECURITY DEFINER y accede.
--   * Elle ne cree PAS le trigger sur auth.users
--     (`on_auth_user_whitelisted_admin`) : ce trigger vit dans le schema auth
--     et depend d'une fonction SECURITY DEFINER qui ecrit dans user_roles.
--     Le recreer ici toucherait au controle d'acces, hors perimetre, et le gel
--     l'interdit. Voir la section 8 du rapport pour ce qui reste a faire.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- 1. Table
-- -----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.admin_whitelist (
  email      text        NOT NULL,
  note       text        NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.admin_whitelist IS
  'Adresses email recevant automatiquement super_admin a l inscription. Aucune politique RLS : acces service_role uniquement.';

-- -----------------------------------------------------------------------------
-- 2. Cle primaire
-- -----------------------------------------------------------------------------

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.admin_whitelist'::regclass
      AND conname = 'admin_whitelist_pkey'
  ) THEN
    ALTER TABLE public.admin_whitelist
      ADD CONSTRAINT admin_whitelist_pkey PRIMARY KEY (email);
  END IF;
END
$$;

-- -----------------------------------------------------------------------------
-- 3. Index unique sur lower(email)
-- -----------------------------------------------------------------------------

CREATE UNIQUE INDEX IF NOT EXISTS idx_admin_whitelist_lower_email
  ON public.admin_whitelist (lower(email));

-- -----------------------------------------------------------------------------
-- 4. Fonction et trigger de normalisation
--    lower(trim(email)) a chaque insertion et mise a jour. Definie sans
--    SECURITY DEFINER : elle ne lit que la ligne en cours et n'a besoin
--    d'aucun privilege eleve.
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.admin_whitelist_normalize()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
  NEW.email := lower(trim(NEW.email));
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_admin_whitelist_normalize ON public.admin_whitelist;

CREATE TRIGGER trg_admin_whitelist_normalize
  BEFORE INSERT OR UPDATE ON public.admin_whitelist
  FOR EACH ROW
  EXECUTE FUNCTION public.admin_whitelist_normalize();

-- -----------------------------------------------------------------------------
-- 5. RLS sans aucune politique
--    RLS activee et zero politique : la table est donc totalement
--    inaccessible a anon et a authenticated, quels que soient les privileges
--    de table. C est l etat releve en production, et c est voulu.
-- -----------------------------------------------------------------------------

ALTER TABLE public.admin_whitelist ENABLE ROW LEVEL SECURITY;

-- Au cas ou une politique aurait ete ajoutee par erreur sur une base
-- reconstruite, on ne la retire pas ici : ce serait une modification de
-- securite non sollicitee. Le rapport signale l ecart s il existe.

-- -----------------------------------------------------------------------------
-- 6. Privileges
--    service_role uniquement. Rien pour anon, rien pour authenticated.
-- -----------------------------------------------------------------------------

GRANT SELECT, INSERT, UPDATE, DELETE ON public.admin_whitelist TO service_role;

COMMIT;
