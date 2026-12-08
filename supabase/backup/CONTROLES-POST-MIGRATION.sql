-- =============================================================================
-- CONTROLES EN LECTURE SEULE — mise en production 018 / 019 / 020
-- =============================================================================
-- Aucune instruction n'ecrit quoi que ce soit. Tout est compatible PostgREST
-- (une seule instruction, pas de meta-commande psql obligatoire).
--
-- MODE D'EMPLOI : executer le bloc correspondant APRES l'etape indiquee, puis
-- comparer avec la colonne « attendu ». Si une valeur diverge, STOP : ne pas
-- enchainer sur l'etape suivante.
--
-- Les valeurs « attendu » sont mesurees, pas supposees : elles ont ete relevees
-- sur la base de repetition (avant/apres) et sur le reflet de production.
-- =============================================================================


-- =============================================================================
-- ETAPE 0 — PHOTO AVANT TOUTE MIGRATION (a conserver)
-- =============================================================================
-- Objectif : disposer d'une reference pour prouver qu'on n'a rien casse.
-- A EXECUTER ET ARCHIVER avant le premier fichier SQL.

SELECT
  (SELECT count(*) FROM public.transactions)                       AS transactions_avant,
  (SELECT count(*) FROM public.transaction_events)                 AS evenements_avant,
  (SELECT count(*) FROM public.profiles)                           AS profils_avant,
  (SELECT count(*) FROM public.user_roles)                         AS roles_avant,
  (SELECT count(*) FROM public.admin_sessions)                     AS sessions_avant,
  (SELECT count(*) FROM public.audit_logs)                         AS audit_avant,
  (SELECT count(*) FROM public.bookmakers)                         AS bookmakers_avant,
  (SELECT count(*) FROM public.announcements)                      AS annonces_avant;

-- Empreinte de la fonction de production AVANT migration (doit correspondre a
-- 0d48dc7b3bf5cb883b5b71115191ef92 — la RPC sans garde SAME_STATUS).
SELECT md5(regexp_replace(
         pg_get_functiondef('public.process_transaction_atomic(uuid,text,uuid,text)'::regprocedure),
         '\s+','','g'))                                            AS empreinte_rpc_avant;


-- =============================================================================
-- ETAPE 1 — APRES 018 (correction SAME_STATUS)
-- =============================================================================
-- La RPC a change de corps, mais RIEN D'AUTRE ne doit avoir bouge.

SELECT
  (pg_get_functiondef('public.process_transaction_atomic(uuid,text,uuid,text)'::regprocedure)
     ILIKE '%SAME_STATUS%')                                        AS same_status_present,
  md5(regexp_replace(
     pg_get_functiondef('public.process_transaction_atomic(uuid,text,uuid,text)'::regprocedure),
     '\s+','','g'))                                                AS empreinte_rpc_apres,
  (SELECT pg_get_userbyid(proowner) FROM pg_proc
     WHERE oid='public.process_transaction_atomic(uuid,text,uuid,text)'::regprocedure)
                                                                   AS proprietaire,
  (SELECT prosecdef FROM pg_proc
     WHERE oid='public.process_transaction_atomic(uuid,text,uuid,text)'::regprocedure)
                                                                   AS security_definer,
  (SELECT proacl::text FROM pg_proc
     WHERE oid='public.process_transaction_atomic(uuid,text,uuid,text)'::regprocedure)
                                                                   AS acl;

-- L'ACL doit rester identique a celle de l'etape 0. Comparer a la main :
--   {postgres=X/postgres,anon=X/postgres,authenticated=X/postgres,service_role=X/postgres}

-- Les donnees n'ont pas bouge (comparer avec l'etape 0).
SELECT
  (SELECT count(*) FROM public.transactions)        AS transactions_apres_018,
  (SELECT count(*) FROM public.transaction_events)  AS evenements_apres_018;

-- ATTENTION — NE PAS TESTER L'ABSENCE DE BLOC EXCEPTION.
-- La fonction de PRODUCTION n'en a pas ; la fonction CORRIGEE (018) en a un,
-- volontairement : il transforme une erreur technique en SERVER_ERROR type
-- plutot qu'en exception brute. Sa presence est donc ATTENDUE apres 018.
-- Ce qui compte est qu'il soit correctement type (NULL::uuid, NULL::text) et
-- qu'il renvoie SERVER_ERROR — verifie separement, voir DOSSIER §6.3.
SELECT (pg_get_functiondef(
          'public.process_transaction_atomic(uuid,text,uuid,text)'::regprocedure)
        ILIKE '%SERVER_ERROR%')                     AS handler_technique_present;
-- attendu apres 018 : true   |   avant 018 : false


-- =============================================================================
-- ETAPE 2 — APRES 019 (Realtime)
-- =============================================================================

SELECT
  (SELECT count(*) FROM pg_publication_tables
     WHERE pubname='supabase_realtime' AND schemaname='public' AND tablename='transactions')
                                                    AS transactions_dans_publication,
  (SELECT count(*) FROM pg_publication_tables
     WHERE pubname='supabase_realtime' AND schemaname='public')                        AS total_tables_publiees;

-- La politique SELECT de `transactions` ne doit PAS avoir ete elargie.
SELECT policyname, cmd, roles::text AS roles
  FROM pg_policies
 WHERE schemaname='public' AND tablename='transactions'
 ORDER BY policyname;
-- attendu : les 3 memes politiques qu'avant (aucune nouvelle, aucune modifiee)


-- =============================================================================
-- ETAPE 3 — APRES 020 (notifications administrateur)
-- =============================================================================

SELECT
  coalesce(to_regclass('public.admin_notifications')::text, 'ABSENTE')
                                                              AS table_notifications,
  (SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('public.admin_notifications'))
                                                              AS rls_actif,
  (SELECT count(*) FROM pg_policies WHERE tablename='admin_notifications')
                                                              AS nb_politiques,
  coalesce((SELECT tgname::text FROM pg_trigger WHERE tgname='trg_admin_notifications'),
           'ABSENT')                                          AS trigger,
  (SELECT count(*) FROM pg_constraint WHERE conrelid = to_regclass('public.admin_notifications'))
                                                              AS nb_contraintes;

-- Contrôle des privilèges : c'est ici que se joue la falsifiabilité.
-- Les fonctions has_*_privilege LEVENT une erreur si la table n'existe pas :
-- on les protege pour que l'etape reste lisible quand 020 n'est pas appliquee.
SELECT
  CASE WHEN to_regclass('public.admin_notifications') IS NULL THEN NULL
       ELSE NOT has_table_privilege('authenticated','public.admin_notifications','UPDATE') END
                                                              AS update_table_interdit,
  CASE WHEN to_regclass('public.admin_notifications') IS NULL THEN NULL
       ELSE has_column_privilege('authenticated','public.admin_notifications','read_at','UPDATE') END
                                                              AS update_read_at_permis,
  CASE WHEN to_regclass('public.admin_notifications') IS NULL THEN NULL
       ELSE NOT has_table_privilege('authenticated','public.admin_notifications','INSERT') END
                                                              AS insert_interdit,
  CASE WHEN to_regclass('public.admin_notifications') IS NULL THEN NULL
       ELSE NOT has_table_privilege('authenticated','public.admin_notifications','DELETE') END
                                                              AS delete_interdit,
  CASE WHEN to_regclass('public.admin_notifications') IS NULL THEN NULL
       ELSE NOT has_table_privilege('anon','public.admin_notifications','SELECT') END
                                                              AS anon_sans_privilege;

-- Le trigger ne doit pas etre appelable directement par un role client.
SELECT
  CASE WHEN to_regprocedure('public.notifier_admin_transaction()') IS NULL THEN NULL
       ELSE has_function_privilege('authenticated','public.notifier_admin_transaction()','EXECUTE') END
                                                              AS fonction_executable_par_client;

-- Aucune autre table ne doit avoir changé de privilèges sur `transactions`.
SELECT relacl::text FROM pg_class WHERE oid='public.transactions'::regclass;
-- attendu : {postgres=arwdDxtm/postgres,authenticated=rxtm/postgres,service_role=arwdDxtm/postgres}


-- =============================================================================
-- ETAPE 4 — APRES DEPLOIEMENT EDGE (verification par comportement)
-- =============================================================================
-- Ces controles ne sont PAS du SQL : ils se font par HTTP, avec un compte de
-- test dedie. Voir DOSSIER-MISE-EN-PRODUCTION.md §6.2.
-- Rappel des attendus :
--   POST .../process  statut deja identique  -> HTTP 409, code SAME_STATUS
--   POST .../process  transaction terminee   -> HTTP 409, code ALREADY_PROCESSED
--   POST .../process  panne RPC              -> HTTP 500, code RPC_FAILED
--   GET  .../api/agent/transactions          -> HTTP 200, { transactions, count }


-- =============================================================================
-- ETAPE 5 — CONTROLE FINAL (integrite apres l'ensemble)
-- =============================================================================

-- 1) Aucun evenement fantome : pas de ligne ou old_status = new_status.
SELECT count(*) AS evenements_sans_transition
  FROM public.transaction_events
 WHERE old_status IS NOT NULL AND old_status = new_status;

-- 2) Aucune transaction en statut inconnu.
SELECT count(*) AS statuts_invalides
  FROM public.transactions
 WHERE status NOT IN ('pending','processing','awaiting_user_action','completed','rejected','cancelled');
                                                                -- attendu : 0

-- 3) Aucune notification orpheline.
-- PostgREST valide TOUT le SQL avant de l'executer : un SELECT sur une table
-- absente leve une erreur meme s'il est dans une branche jamais evaluee.
-- D'ou l'usage de to_jsonb sur un nom dynamique, qui ne resout la relation
-- qu'a l'execution.
DO $$
DECLARE n integer;
BEGIN
  IF to_regclass('public.admin_notifications') IS NULL THEN
    RAISE NOTICE 'notifications_orphelines : table absente (020 non appliquee)';
  ELSE
    EXECUTE 'SELECT count(*) FROM public.admin_notifications n
              WHERE n.transaction_id IS NOT NULL
                AND NOT EXISTS (SELECT 1 FROM public.transactions t WHERE t.id = n.transaction_id)'
      INTO n;
    RAISE NOTICE 'notifications_orphelines = % (attendu 0)', n;
  END IF;
END $$;
                                                                -- attendu : 0

-- 4) Coherence transaction <-> dernier evenement.
SELECT count(*) AS incoherences_historique
  FROM public.transactions t
 WHERE EXISTS (SELECT 1 FROM public.transaction_events e WHERE e.transaction_id = t.id)
   AND t.status IS DISTINCT FROM (
         SELECT e.new_status FROM public.transaction_events e
          WHERE e.transaction_id = t.id
          ORDER BY e.changed_at DESC, e.id DESC LIMIT 1);
-- attendu : 0
-- ATTENTION : si ce nombre n'est PAS 0 AVANT migration, il ne faut pas le lire
-- comme une regression de 018 — c'est alors une incoherence preexistante, a
-- documenter separement. Comparer avec l'etape 0.

-- 5) Invariant des notifications (020).
-- Regle exacte du trigger : destinataires = administrateurs ET super_admins
-- ACTIFS, MOINS l'auteur de l'action s'il est lui-meme administrateur.
-- Le nombre attendu depend donc du nombre d'admins actifs, qui peut changer :
-- il ne faut PAS coder une valeur en dur. Cette requete affiche de quoi
-- comparer sans se tromper.
SELECT
  (SELECT count(*) FROM public.user_roles ur
     JOIN public.profiles p ON p.id = ur.user_id
    WHERE ur.role IN ('admin','super_admin')
      AND COALESCE(p.is_active, true))                        AS admins_actifs_maintenant,
  (SELECT count(DISTINCT recipient_user_id) FROM public.admin_notifications)
                                                              AS destinataires_notifies;

-- Detail par evenement : chaque ligne doit avoir un nombre de destinataires
-- egal a (admins actifs au moment de l'action) ou (admins actifs - 1) si
-- l'auteur etait administrateur.
SELECT t.transaction_reference,
       n.event_type,
       count(DISTINCT n.recipient_user_id) AS destinataires
  FROM public.admin_notifications n
  JOIN public.transactions t ON t.id = n.transaction_id
 GROUP BY t.transaction_reference, n.event_type
 ORDER BY t.transaction_reference, n.event_type;

-- Aucun destinataire ne doit etre duplique pour un meme evenement.
SELECT count(*) AS doublons_destinataire
  FROM (SELECT transaction_id, event_type, recipient_user_id, count(*) c
          FROM public.admin_notifications
         GROUP BY 1,2,3 HAVING count(*) > 1) d;               -- attendu : 0

-- 6) Le declencheur de protection du dernier super_admin est toujours actif.
SELECT count(*) AS garde_super_admin
  FROM pg_trigger
 WHERE tgname='trg_assert_super_admin_present' AND tgenabled <> 'D';
