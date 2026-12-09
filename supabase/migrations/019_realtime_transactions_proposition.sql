-- =============================================================================
-- JASpay — Migration 019 (PROPOSITION) : activer Realtime sur `transactions`
-- =============================================================================
--
-- ETAT DE CE FICHIER : PROPOSITION. IL N'A PAS ETE APPLIQUE EN PRODUCTION.
--   * Aucune migration appliquee.
--   * Teste uniquement sur la base isolee `jaspay_revue`.
--
-- =============================================================================
-- POURQUOI CETTE MIGRATION EST NECESSAIRE
-- =============================================================================
--
--   Releve en lecture seule sur la production le 2026-11-16 :
--
--     - la publication `supabase_realtime` EXISTE ;
--     - elle ne contient AUCUNE table (0 ligne dans pg_publication_tables) ;
--     - donc `public.transactions` n'emet AUCUN evenement.
--
--   Sans cette migration, le code client s'abonne correctement mais ne recoit
--   jamais rien. Les notifications restent muettes, sans erreur visible :
--   c'est le pire des cas, une panne silencieuse.
--
-- =============================================================================
-- CE QUE CETTE MIGRATION NE FAIT PAS — ET C'EST LE POINT IMPORTANT
-- =============================================================================
--
--   * Elle ne modifie AUCUNE politique RLS.
--   * Elle n'ajoute AUCUNE politique permissive.
--   * Elle ne touche ni `anon`, ni les privileges, ni `auth`.
--
--   Etat RLS de `public.transactions` en production (releve, inchange) :
--
--     SELECT : (auth.uid() = user_id)        <- l'utilisateur lit SES lignes
--     UPDATE : false                         <- aucune mise a jour directe
--     DELETE : false                         <- aucune suppression directe
--
--   Ces trois politiques restent exactement telles quelles.
--
-- =============================================================================
-- CONSEQUENCE A CONNAITRE : LES ADMINISTRATEURS NE RECEVRONT RIEN
-- =============================================================================
--
--   Realtime applique la politique SELECT de l'abonne. Un administrateur n'a
--   aujourd'hui AUCUNE politique lui permettant de lire les transactions des
--   autres : il ne recevra donc aucun evenement.
--
--   Ce n'est PAS un defaut de cette migration, et ce n'est pas contournable
--   cote client. Deux options, toutes deux soumises a decision :
--
--   A) Ajouter une politique SELECT reservee au personnel :
--
--        CREATE POLICY "Personnel lit toutes les transactions"
--        ON public.transactions FOR SELECT TO authenticated
--        USING (public.is_admin_or_super_admin());
--
--      Elle donne a admin et super_admin la lecture de TOUTES les
--      transactions via l'API REST, pas seulement via Realtime. C'est une
--      extension reelle des droits, a valider explicitement.
--
--   B) Ne rien changer aux droits, et faire porter les notifications
--      administrateur par un canal dedie (Edge Function + table de
--      notifications), qui contourne Realtime sans elargir RLS.
--
--   La presente migration s'en tient au perimetre « activer l'emission ».
--   L'option A est fournie en commentaire, NON EXECUTEE, pour decision.
--
--   Pour l'UTILISATEUR, en revanche, tout fonctionne des cette migration : sa
--   politique SELECT existe deja, il recoit donc les changements de statut de
--   ses propres transactions. C'est le cas d'usage du LOT 3.
--
-- =============================================================================
-- ROLLBACK
-- =============================================================================
--
--   ALTER PUBLICATION supabase_realtime DROP TABLE public.transactions;
--
-- =============================================================================

BEGIN;

-- `ALTER PUBLICATION ... ADD TABLE` echoue si la table y est deja. On verifie
-- donc d'abord, pour que la migration soit rejouable sans erreur.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'transactions'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.transactions;
  END IF;
END $$;

COMMIT;


-- =============================================================================
-- VERIFICATION APRES APPLICATION
-- =============================================================================
--
--   SELECT schemaname, tablename
--   FROM pg_publication_tables
--   WHERE pubname = 'supabase_realtime';
--   -- attendu : 1 ligne, public.transactions
--
--   Puis, depuis le client, avec la session d'un UTILISATEUR :
--     - creer un depot (banc isole uniquement) ;
--     - faire passer son statut a `completed` via l'Edge ;
--     - la page /transactions doit afficher l'annonce sans rechargement.
--
-- =============================================================================
-- OPTION A — POUR DECISION, NON EXECUTEE
-- =============================================================================
--
--   BEGIN;
--   CREATE POLICY "Personnel lit toutes les transactions"
--   ON public.transactions FOR SELECT TO authenticated
--   USING (public.is_admin_or_super_admin());
--   COMMIT;
--
--   A n'appliquer qu'apres validation explicite du proprietaire : cette
--   politique ELARGIT les droits de lecture en production.
--
-- =============================================================================
