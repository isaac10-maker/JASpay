-- =============================================================================
-- JASpay — Migration 020 (PROPOSITION) : canal prive de notifications admin
-- =============================================================================
--
-- ETAT DE CE FICHIER : PROPOSITION. IL N'A PAS ETE APPLIQUE EN PRODUCTION.
--   * Aucune migration appliquee.
--   * Teste uniquement sur la base isolee `jaspay_revue`.
--
-- =============================================================================
-- POURQUOI UNE TABLE DEDIEE (OPTION B, RETENUE)
-- =============================================================================
--
--   Pour que la cloche de l'administration fonctionne, Realtime devrait
--   emettre sur `public.transactions`. Or Realtime applique la politique
--   SELECT de l'abonne, et la seule politique existante sur `transactions`
--   est `(auth.uid() = user_id)`. Aucun administrateur ne peut donc lire les
--   transactions des autres, et n'en recevrait aucun evenement.
--
--   L'option A — ajouter une politique SELECT `is_admin_or_super_admin()` sur
--   `transactions` — elargirait la lecture de TOUTES les transactions a tout
--   administrateur, y compris via l'API REST. C'est une extension reelle des
--   droits, disproportionnee pour faire fonctionner une cloche.
--
--   L'option B retenue : une table `admin_notifications` dont chaque ligne est
--   adressee a UN destinataire precis. La politique de lecture s'ecrit
--   `recipient_user_id = auth.uid()`, donc un administrateur ne peut voir que
--   ce qui lui est adresse. La lecture des transactions reste inchangee.
--
--   `public.transactions` N'EST PAS ajoutee a la publication Realtime par
--   cette migration : ce n'est plus necessaire pour l'administration, et pour
--   l'utilisateur cela reste le role de la migration 019.
--
-- =============================================================================
-- MODELE
-- =============================================================================
--
--   Conventions du projet respectees (relevees sur les tables existantes) :
--     - identifiants `uuid` avec `gen_random_uuid()` ;
--     - horodatages `timestamptz` avec `now()` ;
--     - RLS activee sur toute table exposee.
--
--   `dedupe_key` : cle d'unicite. Elle empeche qu'un meme evenement soit
--   notifie deux fois, y compris si le trigger est rejoue. Sa forme est
--   `<id_transaction>:<type_evenement>:<destinataire>`.
--
--   Cette table ne contient AUCUN OTP, aucun numero marchand, aucun jeton,
--   aucun secret. Uniquement : un identifiant de transaction, un type
--   d'evenement, un titre et un corps courts.
--
-- =============================================================================
-- QUI ECRIT LES NOTIFICATIONS
-- =============================================================================
--
--   Un trigger `SECURITY DEFINER` sur `public.transactions`, apres INSERT et
--   apres UPDATE du statut. Pourquoi un trigger plutot qu'un appel d'Edge :
--
--     - il s'execute DANS LA MEME TRANSACTION que l'ecriture metier, donc une
--       notification ne peut pas etre perdue si le reseau tombe ;
--     - il n'expose aucune route HTTP supplementaire ;
--     - aucun client ne peut le contourner.
--
--   Durcissements appliques, conformement aux exigences :
--     - `SET search_path = public, pg_temp` (pas de detournement de schema) ;
--     - tous les objets qualifies (`public.user_roles`, etc.) ;
--     - `REVOKE EXECUTE ... FROM PUBLIC, anon, authenticated` : la fonction de
--       trigger n'est pas appelable directement ;
--     - il ne lit `transactions` que pour la ligne qui vient d'etre ecrite :
--       il n'ouvre AUCUNE lecture nouvelle pour personne, et ne modifie
--       aucune politique RLS.
--
-- =============================================================================
-- ROLLBACK
-- =============================================================================
--
--   DROP TRIGGER IF EXISTS trg_admin_notifications ON public.transactions;
--   DROP FUNCTION IF EXISTS public.notifier_admin_transaction();
--   DROP TABLE IF EXISTS public.admin_notifications;
--
--   Ce rollback est complet : la table, ses index, ses politiques et le
--   trigger disparaissent. Aucune autre table n'est touchee.
--
-- =============================================================================

BEGIN;

-- --- 1. Table ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.admin_notifications (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  transaction_id    uuid REFERENCES public.transactions(id) ON DELETE CASCADE,
  event_type        text NOT NULL,
  title             text NOT NULL,
  body              text,
  reference         text,
  amount            numeric,
  currency          text DEFAULT 'XOF',
  transaction_type  text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  read_at           timestamptz,
  -- Cle d'unicite : empeche la double notification d'un meme evenement.
  dedupe_key        text NOT NULL UNIQUE,
  CONSTRAINT admin_notifications_event_type_check
    CHECK (event_type IN ('created', 'processing', 'completed', 'rejected', 'cancelled'))
);

COMMENT ON TABLE public.admin_notifications IS
  'Notifications adressees a un administrateur precis. Aucune donnee sensible : ni OTP, ni numero marchand, ni jeton.';

CREATE INDEX IF NOT EXISTS idx_admin_notifications_recipient
  ON public.admin_notifications (recipient_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_admin_notifications_non_lues
  ON public.admin_notifications (recipient_user_id)
  WHERE read_at IS NULL;

-- --- 2. Privileges de table ------------------------------------------------
--
-- RLS filtre les LIGNES, il ne donne pas le droit d'acceder a la TABLE. Sans
-- GRANT, un administrateur authentifie recoit « permission denied for table »
-- meme avec une politique parfaite. Ce defaut a ete constate sur banc :
-- la politique etait bonne, l'acces refusait avant de l'atteindre.
--
-- On accorde donc UNIQUEMENT ce qui est necessaire :
--   - SELECT a `authenticated` ;
--   - UPDATE **sur la seule colonne `read_at`**, PAS un UPDATE de table ;
--   - rien du tout a `anon` : reactive on retire explicitement ;
--   - ni INSERT ni DELETE a personne : seule la fonction de trigger, en
--     SECURITY DEFINER, ecrit et supprime.
--
-- CORRECTION MESUREE SUR BANC (repetition generale du 2026-12-07) :
--   Un `GRANT UPDATE` de table laissait un administrateur authentifie
--   reecrire `title`, `body`, `amount` ou `recipient_user_id`. Demonstration :
--     SET ROLE authenticated; UPDATE admin_notifications SET title='TITRE FALSIFIE';
--     -> UPDATE 1   (accepte : le contenu d'une notification est falsifiable)
--   La politique RLS ne protege pas de cela : elle filtre les LIGNES, pas les
--   COLONNES. Seul un privilege au niveau colonne l'empeche.
--
--   Avec `GRANT UPDATE (read_at)`, la meme requete echoue avec
--   « permission denied for table admin_notifications ».
--
-- On retire d'abord tout privilege de table herite d'une application anterieure,
-- sinon un `GRANT UPDATE (read_at)` posterieur ne RETIRE pas l'UPDATE de table.
REVOKE UPDATE ON public.admin_notifications FROM authenticated;
GRANT SELECT ON public.admin_notifications TO authenticated;
GRANT UPDATE (read_at) ON public.admin_notifications TO authenticated;
REVOKE INSERT, DELETE ON public.admin_notifications FROM authenticated;
REVOKE ALL ON public.admin_notifications FROM anon;

-- --- 3. RLS -----------------------------------------------------------------
ALTER TABLE public.admin_notifications ENABLE ROW LEVEL SECURITY;

-- Lecture : SES notifications, et seulement si le role est encore autorise.
-- La verification du role est refaite ici : retirer le role admin a un compte
-- lui retire immediatement l'acces a ses notifications.
DROP POLICY IF EXISTS "Administrateur lit ses propres notifications" ON public.admin_notifications;
CREATE POLICY "Administrateur lit ses propres notifications"
ON public.admin_notifications
FOR SELECT
TO authenticated
USING (
  recipient_user_id = auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.role IN ('admin', 'super_admin')
  )
);

-- Marquage comme lu : l'administrateur ne peut modifier QUE `read_at`, et
-- uniquement sur ses propres lignes. Une politique UPDATE plus large
-- permettrait de reecrire le titre ou la cible d'une notification.
DROP POLICY IF EXISTS "Administrateur marque ses notifications comme lues" ON public.admin_notifications;
CREATE POLICY "Administrateur marque ses notifications comme lues"
ON public.admin_notifications
FOR UPDATE
TO authenticated
USING (
  recipient_user_id = auth.uid()
  AND EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid() AND ur.role IN ('admin', 'super_admin')
  )
)
WITH CHECK (
  recipient_user_id = auth.uid()
);

-- Aucune politique INSERT ni DELETE : seuls le trigger (SECURITY DEFINER) et
-- le service_role ecrivent. Un client ne peut ni fabriquer ni supprimer une
-- notification.

-- --- 4. Trigger de creation ------------------------------------------------
CREATE OR REPLACE FUNCTION public.notifier_admin_transaction()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_libelle_type TEXT;
  v_libelle_statut TEXT;
  v_titre TEXT;
  v_body TEXT;
  v_dest RECORD;
BEGIN
  v_libelle_type := CASE NEW.transaction_type
    WHEN 'deposit' THEN 'Dépôt'
    WHEN 'withdrawal' THEN 'Retrait'
    ELSE 'Transaction'
  END;

  -- Evenement et libelle. Sur un INSERT, l'evenement est toujours `created`.
  IF TG_OP = 'INSERT' THEN
    v_titre := 'Nouveau' || ' ' || lower(v_libelle_type) || ' reçu';
  ELSE
    -- Pas de changement de statut : rien a notifier.
    IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
      RETURN NEW;
    END IF;
    v_libelle_statut := CASE NEW.status
      WHEN 'processing' THEN 'en cours de traitement'
      WHEN 'completed' THEN 'validé'
      WHEN 'rejected' THEN 'refusé'
      WHEN 'cancelled' THEN 'annulé'
      ELSE NULL
    END;
    IF v_libelle_statut IS NULL THEN
      RETURN NEW;
    END IF;
    v_titre := v_libelle_type || ' ' || v_libelle_statut;
  END IF;

  v_body := COALESCE(to_char(NEW.amount, 'FM999G999G999'), '0') || ' ' ||
            COALESCE(NEW.currency, 'XOF');
  IF NEW.transaction_reference IS NOT NULL THEN
    v_body := v_body || ' — ' || NEW.transaction_reference;
  END IF;

  -- Destinataires : administrateurs et super administrateurs ACTIFS.
  -- On ne notifie pas l'auteur de l'action pour eviter qu'il se notifie
  -- lui-meme de son propre clic.
  FOR v_dest IN
    SELECT ur.user_id
    FROM public.user_roles ur
    JOIN public.profiles p ON p.id = ur.user_id
    WHERE ur.role IN ('admin', 'super_admin')
      AND COALESCE(p.is_active, true) = true
      AND ur.user_id <> COALESCE(auth.uid(), '00000000-0000-0000-0000-000000000000'::uuid)
  LOOP
    INSERT INTO public.admin_notifications (
      recipient_user_id, transaction_id, event_type, title, body,
      reference, amount, currency, transaction_type, dedupe_key
    ) VALUES (
      v_dest.user_id,
      NEW.id,
      CASE TG_OP WHEN 'INSERT' THEN 'created' ELSE NEW.status END,
      v_titre,
      v_body,
      NEW.transaction_reference,
      NEW.amount,
      NEW.currency,
      NEW.transaction_type,
      NEW.id::text || ':' || (CASE TG_OP WHEN 'INSERT' THEN 'created' ELSE NEW.status END)
        || ':' || v_dest.user_id::text
    )
    -- Rejeu du trigger ou appel concurrent : la notification n'est ecrite
    -- qu'une fois.
    ON CONFLICT (dedupe_key) DO NOTHING;
  END LOOP;

  RETURN NEW;
END;
$function$;

-- La fonction de trigger n'est pas appelable directement.
REVOKE EXECUTE ON FUNCTION public.notifier_admin_transaction() FROM PUBLIC;
REVOKE EXECUTE ON FUNCTION public.notifier_admin_transaction() FROM anon;
REVOKE EXECUTE ON FUNCTION public.notifier_admin_transaction() FROM authenticated;

DROP TRIGGER IF EXISTS trg_admin_notifications ON public.transactions;
CREATE TRIGGER trg_admin_notifications
AFTER INSERT OR UPDATE OF status ON public.transactions
FOR EACH ROW
EXECUTE FUNCTION public.notifier_admin_transaction();

-- --- 5. Realtime sur la table de notifications ----------------------------
-- Emission des nouvelles notifications. La RLS ci-dessus s'applique a
-- l'abonne : chaque administrateur ne recoit que SES lignes.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'admin_notifications'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.admin_notifications;
  END IF;
END $$;

COMMIT;


-- =============================================================================
-- VERIFICATION APRES APPLICATION (banc uniquement)
-- =============================================================================
--
--   1. Creer une transaction en tant qu'utilisateur :
--        -> une ligne `admin_notifications` par administrateur actif.
--   2. Rejouer l'insertion du trigger :
--        -> aucune nouvelle ligne (dedupe_key).
--   3. Passer le statut a `processing` puis `completed` :
--        -> deux nouvelles lignes par administrateur, pas plus.
--   4. Se connecter en administrateur :
--        SELECT * FROM admin_notifications;   -> seulement les siennes.
--   5. Se connecter en utilisateur ordinaire :
--        SELECT * FROM admin_notifications;   -> 0 ligne.
--   6. Se connecter en agent :
--        SELECT * FROM admin_notifications;   -> 0 ligne.
--   7. `transactions` n'est PAS dans pg_publication_tables pour
--      supabase_realtime, sauf si la migration 019 a ete appliquee.
--
-- =============================================================================
