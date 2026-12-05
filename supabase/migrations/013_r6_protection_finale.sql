-- =============================================================================
-- JASpay — Migration 013 : protection du dernier super administrateur actif
-- CONSOLIDATION FINALE DE R6
-- =============================================================================
--
-- ETAT DE CE FICHIER : proposition soumise a revue.
--   * N A PAS ETE APPLIQUEE EN PRODUCTION.
--   * Aucune donnee, aucun privilege, aucun secret modifie en production.
--
-- OBJET
--
--   Remplacer 010b + 010c + 010d + 010e, quatre propositions successives dont
--   aucune n a ete appliquee, par UN SEUL fichier coherent, sans doublon de
--   fonction ni de trigger.
--
--   Ne modifie PAS la migration 010 : elle la SUBSITUE en la remplacant
--   proprement. Apres application, la protection de la 010 reste assuree, par
--   une version plus stricte installee sous le meme nom de trigger.
--
-- =============================================================================
-- CE QUI CHANGE PAR RAPPORT A LA PRODUCTION ACTUELLE (010 seule)
-- =============================================================================
--
--   La 010 installe UN trigger differe sur user_roles, qui compte les LIGNES
--   de role super_admin, sans regarder is_active. Trois defauts en decoulent,
--   tous mesures sur banc isole :
--
--   1. SUSPENSION NON COUVERTE. Suspendre le dernier SA actif ne touche pas
--      user_roles ; la garde de la 010 ne voit rien. SA_actifs passe de 1 a 0.
--
--   2. SUPPRESSION DE PROFIL NON COUVERTE. DELETE sur profiles du dernier SA
--      actif : la 010 compte les roles, qui sont toujours la (le role survit a
--      la suppression du profil). Elle voit 2 roles et laisse passer.
--
--   3. TRUNCATE NON COUVERT. TRUNCATE ne declenche aucun trigger de ligne.
--
--   A quoi s'ajoute un defaut de mode : un trigger cree sans mention explicite
--   est en mode ENABLE, donc inoperant pour toute session ayant pose
--   session_replication_role = replica. Mesure : SA_actifs = 0 atteint.
--
-- =============================================================================
-- LES CINQ DECISIONS DE CONCEPTION
-- =============================================================================
--
--   D1. VERROU EN BEFORE STATEMENT (reprise de 010d).
--       Le verrou consultatif est pris dans un trigger de niveau INSTRUCTION,
--       qui s execute avant que la premiere ligne ne soit verrouillee.
--       Si on le prend dans un trigger BEFORE ROW, PostgreSQL a deja acquis le
--       verrou de ligne : deux transactions touchant des lignes differentes
--       s'attendent mutuellement, et c'est le detecteur de deadlock qui tranche
--       (mesure faite : "deadlock detected"). L'etat final reste sain, mais la
--       garantie depend alors du detecteur, pas de la garde.
--
--   D2. CONTROLE DIFFERE, PAS IMMEDIAT.
--       Le comptage a lieu au COMMIT, dans un CONSTRAINT TRIGGER
--       DEFERRABLE INITIALLY DEFERRED.
--       Une version anterieure (010c) controlait en BEFORE ROW, ce qui
--       INTERDISAIT la sequence legitime "revoquer l'ancien SA puis promouvoir
--       le nouveau dans la meme transaction" : au moment du DELETE, le nouveau
--       n'a pas encore recu son role, le comptage voit 0 et refuse.
--       La 010 avait deja resolu ce point par le differe ; le conserver est
--       indispensable. Le differe apporte aussi la propriete que la garde juge
--       l'ETAT FINAL et non un etat intermediaire arbitraire.
--
--   D3. LE CONTROLE NE SE PRONONCE QUE SUR UNE PERTE DE SA.
--       Chaque trigger differe dispose de OLD et NEW, donc il sait si la ligne
--       concernee etait un super_admin. C'est ce qui permet de ne PAS bloquer
--       des operations sans rapport lorsqu'il n'existe aucun SA actif : sans
--       cette precaution, sur une plateforme a 0 SA, supprimer le profil d'un
--       utilisateur ordinaire serait refuse. La reprise reste ainsi possible
--       dans tous les cas, et sans effet de bord.
--
--   D4. TRUNCATE REFUSE SANS CONDITION.
--       TRUNCATE ne declenche aucun trigger de ligne. Il faut un trigger
--       BEFORE TRUNCATE FOR EACH STATEMENT. On refuse : vider profiles ou
--       user_roles n'a aucun usage legitime en exploitation, et TRUNCATE
--       supprime aussi les donnees d'audit attachees.
--
--   D5. ENABLE ALWAYS SUR LES SEPT TRIGGERS DE PROTECTION (reprise de 010e).
--       Mesure de la matrice mode x session dans le rapport. Seul ALWAYS
--       protege a la fois en session normale et sous
--       session_replication_role = replica. ENABLE (defaut) est contourne sous
--       replica ; ENABLE REPLICA serait un remede pire que le mal, puisqu'il
--       ne protegerait plus en fonctionnement normal.
--
-- =============================================================================
-- CE QUE CETTE MIGRATION NE GARANTIT PAS — a lire avant de valider
-- =============================================================================
--
--   * Le BANNISSEMENT COTE AUTH (banned_until dans GoTrue) ne modifie ni
--     profiles ni user_roles. Aucune garde declenchee par ces deux tables ne
--     peut le voir. Aucun trigger sur auth.users n'est propose ici : voir
--     section 6 du dossier, la justification est deja redigee en 010c et
--     reste valable.
--   * UN SUPERUSER contourne tout trigger (DISABLE TRIGGER, DROP TRIGGER).
--     Aucune garde declarative n'y survit. La seule parade est de ne pas
--     distribuer ce privilege.
--   * Une RESTAURATION de sauvegarde qui ne rejoue pas les triggers, ou qui
--     est faite en superuser, echappe a la garde.
--   * Le decalage de la garde TRUNCATE avec les outils de reinitialisation de
--     test est traite SEPAREMENT : voir r6-final/90-outils-test.md. La garde
--     n'est pas affaiblie pour faire plaisir aux tests ; ce sont les tests qui
--     s'adaptent.
--
-- =============================================================================

BEGIN;

-- =============================================================================
-- SECTION 0 — Garde d'idempotence
-- =============================================================================
-- Cette migration doit pouvoir etre rejouee sans creer de doublon. Tous les
-- objets sont donc soit recrees (CREATE OR REPLACE / DROP IF EXISTS), soit
-- recibles. Un controle explicite verifie qu'aucun doublon ne subsiste a la
-- fin (section 8).
-- =============================================================================

-- =============================================================================
-- SECTION 1 — Fonctions
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1.1 Verrou consultatif, pris au niveau INSTRUCTION (decision D1)
-- -----------------------------------------------------------------------------
-- Un seul verrou pour toute la garde, nomme explicitement. Toutes les
-- transactions le prennent avant tout verrou de ligne : l'ordre d'acquisition
-- est total, donc aucun cycle possible.
--
-- Le verrou est transactionnel : il n'est rendu qu'au COMMIT ou au ROLLBACK.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.r6_verrou_garde_super_admin()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  -- hashtext() donne une cle stable pour une chaine donnee.
  PERFORM pg_advisory_xact_lock(hashtext('jaspay.garde_super_admin'));
  RETURN NULL;  -- trigger de niveau instruction : valeur de retour ignoree
END;
$function$;

-- -----------------------------------------------------------------------------
-- 1.2 Controle differe sur user_roles (decisions D2 et D3)
-- -----------------------------------------------------------------------------
-- Remplace la version de la 010 sous le MEME nom, pour que le declencheur
-- porte par la production soit simplement substitue.
--
-- Difference avec la 010 : le comptage joint profiles et exige is_active.
-- La 010 comptait les lignes de role ; suspendre un SA ne retire pas sa ligne
-- de role, donc la 010 ne voyait pas la suspension.
--
-- IMPORTANT : trigger APRES, donc la ligne concernee n'est plus visible au
-- moment du controle. Aucune exclusion de la ligne courante n'est necessaire,
-- contrairement a une version BEFORE ROW qui, elle, se comptait elle-meme.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.assert_super_admin_present()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_retire_un_sa boolean;
  v_actifs        integer;
BEGIN
  -- Ne se prononce que si CETTE ligne retire un super_admin.
  IF TG_OP = 'DELETE' THEN
    v_retire_un_sa := (OLD.role = 'super_admin');
  ELSIF TG_OP = 'UPDATE' THEN
    v_retire_un_sa := (OLD.role = 'super_admin' AND NEW.role IS DISTINCT FROM 'super_admin');
  ELSE
    v_retire_un_sa := false;   -- INSERT : ne peut pas reduire le compte
  END IF;

  IF NOT v_retire_un_sa THEN
    RETURN NULL;               -- trigger APRES : valeur de retour ignoree
  END IF;

  SELECT count(*)
    INTO v_actifs
    FROM public.user_roles ur
    JOIN public.profiles p ON p.id = ur.user_id
   WHERE ur.role = 'super_admin'
     AND p.is_active;

  IF v_actifs < 1 THEN
    RAISE EXCEPTION
      'DERNIER_SUPER_ADMIN_ACTIF: operation refusee, elle laisserait la plateforme sans aucun super administrateur actif.'
      USING ERRCODE = 'P0001',
            HINT = 'Nommez ou reactivez un autre super administrateur avant de retirer le dernier.';
  END IF;

  RETURN NULL;
END;
$function$;

-- -----------------------------------------------------------------------------
-- 1.3 Controle differe sur profiles — suspension ET suppression
-- -----------------------------------------------------------------------------
-- Meme logique, appliquee aux deux facons de perdre un SA actif depuis
-- profiles : le passer a is_active = false, ou supprimer sa ligne.
--
-- Le role survit a la suppression du profil (user_roles.user_id reference
-- auth.users, pas profiles). On peut donc encore savoir au COMMIT si la ligne
-- supprimee portait le role, par une lecture de user_roles sur OLD.id.
--
-- Cas de la suppression du COMPTE AUTH : la cascade depuis auth.users efface
-- profiles ET user_roles. Le role a alors deja disparu quand ce trigger
-- s'execute ; c'est le trigger de la section 1.2 qui voit la suppression du
-- role et tranche. Les deux se couvrent mutuellement, sans double refus.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.assert_super_admin_actif_present()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_perte     boolean := false;
  v_porte_role boolean;
  v_actifs    integer;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    -- Seule la transition actif -> inactif est une perte.
    v_perte := (OLD.is_active AND NOT NEW.is_active);
  ELSIF TG_OP = 'DELETE' THEN
    v_perte := true;
  END IF;

  IF NOT v_perte THEN
    RETURN NULL;
  END IF;

  -- La ligne concernee portait-elle le role super_admin ?
  -- Si le role a deja ete efface par cascade, EXISTS est faux : le trigger
  -- 1.2 prend alors le relais. On ne double pas le refus.
  SELECT EXISTS (
    SELECT 1
      FROM public.user_roles ur
     WHERE ur.user_id = OLD.id
       AND ur.role = 'super_admin'
  ) INTO v_porte_role;

  IF NOT v_porte_role THEN
    RETURN NULL;
  END IF;

  SELECT count(*)
    INTO v_actifs
    FROM public.user_roles ur
    JOIN public.profiles p ON p.id = ur.user_id
   WHERE ur.role = 'super_admin'
     AND p.is_active;

  IF v_actifs < 1 THEN
    RAISE EXCEPTION
      'DERNIER_SUPER_ADMIN_ACTIF: ce compte est le dernier super administrateur actif. Suspension ou suppression refusee.'
      USING ERRCODE = 'P0001',
            HINT = 'Nommez ou reactivez un autre super administrateur avant cette operation.';
  END IF;

  RETURN NULL;
END;
$function$;

-- -----------------------------------------------------------------------------
-- 1.4 Refus de TRUNCATE (decision D4)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.refuse_truncate_garde_super_admin()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  RAISE EXCEPTION
    'DERNIER_SUPER_ADMIN_ACTIF: TRUNCATE de % refuse. Cette table porte la garde du dernier super administrateur actif. Utilisez DELETE, qui est controle.',
    TG_TABLE_NAME
    USING ERRCODE = 'P0001';
END;
$function$;

-- =============================================================================
-- SECTION 2 — Retrait des objets des propositions anterieures
-- =============================================================================
-- Cette section rend la migration rejouable et sans doublon, y compris sur une
-- base ou 010b, 010c, 010d ou 010e auraient ete essayees puis laissees en
-- place. Elle retire AUSSI le trigger de la 010, qui est recree section 3 sous
-- le meme nom, dans sa forme consolidee.
-- =============================================================================
DROP TRIGGER IF EXISTS trg_assert_super_admin_present        ON public.user_roles;
DROP TRIGGER IF EXISTS trg_assert_super_admin_actif_present  ON public.profiles;
DROP TRIGGER IF EXISTS trg_assert_super_admin_profil_delete  ON public.profiles;
DROP TRIGGER IF EXISTS trg_refuse_truncate_profiles          ON public.profiles;
DROP TRIGGER IF EXISTS trg_refuse_truncate_user_roles        ON public.user_roles;
DROP TRIGGER IF EXISTS trg_verrou_garde_profiles             ON public.profiles;
DROP TRIGGER IF EXISTS trg_verrou_garde_user_roles           ON public.user_roles;

-- Fonctions des propositions anterieures, devenues sans objet. Elles ne sont
-- referencees par aucun trigger apres la section 3.
DROP FUNCTION IF EXISTS public.prendre_verrou_garde_super_admin();

-- =============================================================================
-- SECTION 3 — Les sept triggers de protection
-- =============================================================================
-- Creees ici sans mention de mode : la section 4 les passe en ALWAYS.
-- On ne les cree pas directement en ALWAYS car ALTER TABLE ... ENABLE ALWAYS
-- TRIGGER est plus lisible en un bloc verifiable, et rend le controle de la
-- section 8 direct.
-- =============================================================================

-- 3.1 et 3.2 — verrou au niveau instruction (D1)
-- INSERT n'est pas couvert : une insertion ne peut pas reduire le nombre de SA,
-- et la couvrir bloquerait la reprise apres une perte totale.
CREATE TRIGGER trg_verrou_garde_profiles
  BEFORE UPDATE OR DELETE ON public.profiles
  FOR EACH STATEMENT
  EXECUTE FUNCTION public.r6_verrou_garde_super_admin();

CREATE TRIGGER trg_verrou_garde_user_roles
  BEFORE UPDATE OR DELETE ON public.user_roles
  FOR EACH STATEMENT
  EXECUTE FUNCTION public.r6_verrou_garde_super_admin();

-- 3.3 — retrait du role (D2, D3)
CREATE CONSTRAINT TRIGGER trg_assert_super_admin_present
  AFTER INSERT OR UPDATE OR DELETE ON public.user_roles
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION public.assert_super_admin_present();

-- 3.4 — suspension du profil (D2, D3)
-- Pas de liste de colonnes : CREATE CONSTRAINT TRIGGER n'admet pas la clause
-- OF. La fonction elle-meme ne retient que la transition actif -> inactif.
CREATE CONSTRAINT TRIGGER trg_assert_super_admin_actif_present
  AFTER UPDATE ON public.profiles
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION public.assert_super_admin_actif_present();

-- 3.5 — suppression du profil (D2, D3)
CREATE CONSTRAINT TRIGGER trg_assert_super_admin_profil_delete
  AFTER DELETE ON public.profiles
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION public.assert_super_admin_actif_present();

-- 3.6 et 3.7 — TRUNCATE refuse (D4)
CREATE TRIGGER trg_refuse_truncate_profiles
  BEFORE TRUNCATE ON public.profiles
  FOR EACH STATEMENT
  EXECUTE FUNCTION public.refuse_truncate_garde_super_admin();

CREATE TRIGGER trg_refuse_truncate_user_roles
  BEFORE TRUNCATE ON public.user_roles
  FOR EACH STATEMENT
  EXECUTE FUNCTION public.refuse_truncate_garde_super_admin();

-- =============================================================================
-- SECTION 4 — Mode ALWAYS sur les sept triggers de protection (D5)
-- =============================================================================
-- Sans cela, toute session ayant pose session_replication_role = replica
-- contourne l'integralite de la garde. Le banc a mesure SA_actifs = 0 dans ce
-- cas avec le mode par defaut.
--
-- NE SONT PAS TOUCHES, volontairement :
--   * trg_audit_automatic_super_admin_grant : ecrit une trace d'audit. Sous
--     replica (restauration, replication), ne pas ecrire de trace est le
--     comportement souhaite.
--   * update_profiles_updated_at et les autres update_*_updated_at :
--     metadonnee sans portee de securite.
-- =============================================================================
ALTER TABLE public.profiles   ENABLE ALWAYS TRIGGER trg_verrou_garde_profiles;
ALTER TABLE public.profiles   ENABLE ALWAYS TRIGGER trg_assert_super_admin_actif_present;
ALTER TABLE public.profiles   ENABLE ALWAYS TRIGGER trg_assert_super_admin_profil_delete;
ALTER TABLE public.profiles   ENABLE ALWAYS TRIGGER trg_refuse_truncate_profiles;

ALTER TABLE public.user_roles ENABLE ALWAYS TRIGGER trg_verrou_garde_user_roles;
ALTER TABLE public.user_roles ENABLE ALWAYS TRIGGER trg_assert_super_admin_present;
ALTER TABLE public.user_roles ENABLE ALWAYS TRIGGER trg_refuse_truncate_user_roles;

-- =============================================================================
-- SECTION 5 — Privileges EXECUTE des fonctions de garde
-- =============================================================================
-- SECURITY DEFINER est indispensable : les fonctions comptent des lignes que la
-- RLS de l'appelant pourrait masquer. Sans definer, un appelant dont la RLS
-- cache des lignes compterait moins de SA que la realite, et la garde
-- laisserait passer. search_path est fige a public, pg_temp pour empecher la
-- substitution d'objets par un schema place devant.
--
-- Ces fonctions ne sont PAS destinees a un appel RPC. Un trigger s'execute avec
-- les droits de son proprietaire : aucun GRANT n'est necessaire a son
-- fonctionnement. On reproduit neanmoins l'ACL de la 010 en production
-- ({postgres, service_role}) pour que l'etat soit stable et comparable, et on
-- ne laisse RIEN a anon ni a authenticated.
--
-- On accorde aussi a service_role, et non a authenticated : c'est l'ACL relevee
-- en production sur assert_super_admin_present. Toute difference ferait echouer
-- la comparaison d'etat du rollback.
-- =============================================================================
REVOKE ALL ON FUNCTION public.r6_verrou_garde_super_admin()    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.assert_super_admin_present()     FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.assert_super_admin_actif_present() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.refuse_truncate_garde_super_admin() FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.r6_verrou_garde_super_admin()    TO service_role;
GRANT EXECUTE ON FUNCTION public.assert_super_admin_present()     TO service_role;
GRANT EXECUTE ON FUNCTION public.assert_super_admin_actif_present() TO service_role;
GRANT EXECUTE ON FUNCTION public.refuse_truncate_garde_super_admin() TO service_role;

-- =============================================================================
-- SECTION 5bis — Retrait du privilege TRUNCATE aux roles applicatifs
-- =============================================================================
-- MESURE EN PRODUCTION (lecture seule, 2026-12-04) :
--   TRUNCATE est accorde a anon ET a authenticated sur LES 14 TABLES du schema
--   public, et a service_role sur les memes 14. C'est le
--       GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated;
--   par defaut de Supabase : ALL inclut TRUNCATE.
--
-- POURQUOI CE N'EST PAS UN DETAIL
--   La RLS ne protege pas de TRUNCATE : ce n'est pas une commande DML, il ne
--   consulte aucune politique. Aujourd'hui, la seule chose qui empeche un
--   client authentifie de vider user_roles est le trigger pose section 3.6/3.7.
--   Un privilege inutile qui n'est retenu que par une garde applicative est un
--   privilege a retirer.
--
-- CE QUI EST RETIRE, ET CE QUI RESTE
--   * retire TRUNCATE a anon et authenticated sur le schema public ;
--   * CONSERVE TRUNCATE a service_role : l'Edge Function et l'exploitation en
--     ont besoin (les suites de test ne s'en servent plus, voir le depot) ;
--   * NE TOUCHE PAS aux GRANT SELECT / INSERT / UPDATE / DELETE : la RLS et les
--     politiques restent identiques, aucun appel metier n'est affecte ;
--   * VERIFIE l'absence de dependance avant de modifier : une politique
--     FOR ALL n'accorde pas TRUNCATE (mesure : sous le role authenticated,
--     has_table_privilege('...','TRUNCATE') = false apres le REVOKE, alors que
--     deux politiques ALL existent sur user_roles).
--   * utilise ALL TABLES IN SCHEMA et non une liste : une liste a maintenir
--     laisserait echapper une table ajoutee plus tard, ce qui est exactement
--     ainsi que le probleme est apparu.
--
-- ROLLBACK : voir section 8 et le fichier rollback-013.sql, qui restaure
-- l'etat de production, TRUNCATE compris.
-- =============================================================================
REVOKE TRUNCATE ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE TRUNCATE ON ALL TABLES IN SCHEMA public FROM authenticated;

-- =============================================================================
-- SECTION 6 — Controles internes de la migration
-- =============================================================================
-- La migration echoue si son propre resultat n'est pas conforme. Un echec ici
-- annule tout le bloc, donc rien n'est applique a moitie.
-- =============================================================================
DO $controle$
DECLARE
  v_nb_sept     integer;
  v_nb_always   integer;
  v_doublons    integer;
  v_trunc_restant integer;
BEGIN
  -- a) les sept triggers existent, sur les bonnes tables
  SELECT count(*) INTO v_nb_sept
    FROM pg_trigger t
    JOIN pg_class c     ON c.oid = t.tgrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public'
     AND NOT t.tgisinternal
     AND t.tgname IN (
       'trg_verrou_garde_profiles',
       'trg_verrou_garde_user_roles',
       'trg_assert_super_admin_present',
       'trg_assert_super_admin_actif_present',
       'trg_assert_super_admin_profil_delete',
       'trg_refuse_truncate_profiles',
       'trg_refuse_truncate_user_roles'
     );

  IF v_nb_sept <> 7 THEN
    RAISE EXCEPTION 'MIGRATION 013: attendu 7 triggers de protection, trouve %.', v_nb_sept;
  END IF;

  -- b) les sept sont en mode ALWAYS
  SELECT count(*) INTO v_nb_always
    FROM pg_trigger t
    JOIN pg_class c     ON c.oid = t.tgrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public'
     AND NOT t.tgisinternal
     AND t.tgenabled = 'A'::"char"
     AND t.tgname IN (
       'trg_verrou_garde_profiles',
       'trg_verrou_garde_user_roles',
       'trg_assert_super_admin_present',
       'trg_assert_super_admin_actif_present',
       'trg_assert_super_admin_profil_delete',
       'trg_refuse_truncate_profiles',
       'trg_refuse_truncate_user_roles'
     );

  IF v_nb_always <> 7 THEN
    RAISE EXCEPTION 'MIGRATION 013: attendu 7 triggers en mode ALWAYS, trouve %.', v_nb_always;
  END IF;

  -- c) aucun doublon de nom de fonction de garde
  SELECT count(*) INTO v_doublons
    FROM (
      SELECT p.proname
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
       WHERE n.nspname = 'public'
         AND p.proname IN (
           'assert_super_admin_present',
           'assert_super_admin_actif_present',
           'refuse_truncate_garde_super_admin',
           'r6_verrou_garde_super_admin',
           'prendre_verrou_garde_super_admin'
         )
       GROUP BY p.proname
      HAVING count(*) > 1
    ) d;

  IF v_doublons <> 0 THEN
    RAISE EXCEPTION 'MIGRATION 013: % fonction(s) de garde en doublon.', v_doublons;
  END IF;

  -- d) TRUNCATE retire a anon et authenticated, conserve a service_role
  SELECT count(*) INTO v_trunc_restant
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public'
     AND c.relkind = 'r'
     AND (has_table_privilege('anon',          c.oid, 'TRUNCATE')
       OR has_table_privilege('authenticated', c.oid, 'TRUNCATE'));

  IF v_trunc_restant <> 0 THEN
    RAISE EXCEPTION 'MIGRATION 013: % table(s) accordent encore TRUNCATE a anon ou authenticated.', v_trunc_restant;
  END IF;

  IF NOT has_table_privilege('service_role', 'public.user_roles', 'TRUNCATE') THEN
    RAISE EXCEPTION 'MIGRATION 013: service_role a perdu TRUNCATE, ce n''est pas voulu.';
  END IF;

  -- e) les privileges metier de authenticated sont intacts
  IF NOT has_table_privilege('authenticated', 'public.profiles',   'SELECT')
     OR NOT has_table_privilege('authenticated', 'public.profiles',   'UPDATE')
     OR NOT has_table_privilege('authenticated', 'public.user_roles', 'SELECT') THEN
    RAISE EXCEPTION 'MIGRATION 013: des privileges metier de authenticated ont ete perdus.';
  END IF;

  RAISE NOTICE 'MIGRATION 013: 7 triggers (7 en ALWAYS), 0 doublon, TRUNCATE retire a anon/authenticated, privileges metier intacts. Conforme.';
END;
$controle$;

COMMIT;

-- =============================================================================
-- SECTION 7 — Verification apres application
-- =============================================================================
-- A executer separement. LECTURE SEULE.
--
--   SELECT c.relname, t.tgname, t.tgenabled::text AS mode
--     FROM pg_trigger t
--     JOIN pg_class c     ON c.oid = t.tgrelid
--     JOIN pg_namespace n ON n.oid = c.relnamespace
--    WHERE n.nspname = 'public' AND NOT t.tgisinternal
--      AND c.relname IN ('profiles','user_roles')
--    ORDER BY 1,2;
--   -- Attendu : A pour les sept gardes, O pour update_profiles_updated_at et
--   --          trg_audit_automatic_super_admin_grant.
--
--   SELECT p.proname, p.proacl::text
--     FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
--    WHERE n.nspname = 'public' AND p.proname LIKE '%super_admin%';
--   -- Attendu : {postgres=X/postgres,service_role=X/postgres}
--
-- =============================================================================
-- SECTION 8 — Rollback
-- =============================================================================
-- Le rollback complet et verifiable est un fichier distinct :
--   r6-final/rollback-013.sql
-- Il restaure l'etat exact de la production (010 seule), y compris l'ACL, et
-- se termine par des controles qui echouent si l'etat n'est pas exact.
-- =============================================================================
