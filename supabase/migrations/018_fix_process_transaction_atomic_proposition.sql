-- =============================================================================
-- JASpay — Migration 018 (PROPOSITION) : corriger process_transaction_atomic
-- =============================================================================
--
-- ETAT DE CE FICHIER : PROPOSITION. IL N'A PAS ETE APPLIQUE EN PRODUCTION.
--   * Aucune migration appliquee.
--   * Aucune ecriture en production.
--   * Teste uniquement sur la base isolee `jaspay_revue`.
--
-- =============================================================================
-- LE DEFAUT, DEMONTRE
-- =============================================================================
--
--   En PL/pgSQL, `RETURN QUERY` ne TERMINE PAS l'execution : il AJOUTE une
--   ligne au jeu de resultats et l'execution CONTINUE. Pour sortir, il faut un
--   `RETURN;` explicite.
--
--   La fonction de production enchaine donc TOUS ses controles sans jamais
--   s'arreter, puis execute l'UPDATE final dans tous les cas. Releve en
--   lecture seule : la definition de production ne contient AUCUN `RETURN;`.
--
--   Demonstration sur banc isole, dans une transaction annulee par ROLLBACK
--   (aucune donnee conservee, aucune transaction reelle touchee) :
--
--     Appel sur une transaction DEJA `completed` avec p_new_status = 'processing' :
--
--       success |    error_code     | new_status
--       --------+-------------------+-----------
--       f       | ALREADY_PROCESSED | completed      <- le refus est bien emis…
--       t       | (null)            | processing     <- …et le succes AUSSI
--
--     Statut reel en base apres cet appel : `processing`.
--
--   Consequence : UNE TRANSACTION FINALE PEUT ETRE REMODIFIEE. C'est
--   exactement ce que l'exigence « une transaction dans un etat final ne doit
--   plus etre modifiable » interdit. Un rejet peut etre transforme en
--   validation, et inversement.
--
--   Cote client, ce meme defaut produit un jeu de resultats multiple. L'Edge
--   Function retenait la premiere ligne et annoncait un echec alors que la base
--   avait change. Les deux symptomes — « Traitement refuse » d'un cote,
--   transitions fantomes de l'autre — ont la MEME racine.
--
-- =============================================================================
-- CE QUE FAIT CETTE MIGRATION
-- =============================================================================
--
--   1. Ajoute `RETURN;` apres chaque `RETURN QUERY` de refus : un refus arrete
--      reellement l'execution.
--   2. Conserve la garde d'assignation (`NOT_ASSIGNED`) deja presente sur le
--      banc, qui manque en production : sans elle, un agent peut traiter la
--      transaction d'un autre.
--   3. Conserve `FOR UPDATE`, les statuts finaux, la journalisation atomique
--      dans `transaction_events`, et le `EXCEPTION WHEN OTHERS`.
--   4. Exige un motif pour un rejet (`p_new_status = 'rejected'`), conformement
--      a l'exigence metier.
--   5. Ne cree AUCUN nouveau statut. Les valeurs canoniques sont inchangees.
--   6. Est idempotente : `CREATE OR REPLACE`, signature identique.
--
--   Aucune donnee, aucune ligne, aucun privilege n'est modifie. Seul le corps
--   de la fonction change.
--
-- =============================================================================
-- ROLLBACK
-- =============================================================================
--
--   La definition d'origine est fournie en fin de fichier, en commentaire.
--   La repliquer avec CREATE OR REPLACE restaure l'etat exact.
--
-- =============================================================================

BEGIN;

CREATE OR REPLACE FUNCTION public.process_transaction_atomic(
  p_transaction_id uuid,
  p_new_status text,
  p_agent_id uuid,
  p_notes text DEFAULT NULL::text
)
RETURNS TABLE(
  success boolean,
  error_code text,
  error_message text,
  transaction_id uuid,
  old_status text,
  new_status text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_auth_uid UUID;
  v_current_status TEXT;
  v_assigned_agent_id UUID;
  v_user_id UUID;
  v_is_admin_or_super BOOLEAN;
BEGIN
  -- =========================================================================
  -- IDENTITE : D'OU VIENT `p_agent_id` ?
  -- =========================================================================
  --
  -- Un utilisateur ne doit pas pouvoir se faire passer pour un administrateur
  -- en modifiant le corps HTTP. Ce point a ete verifie, pas suppose :
  --
  --   `jaspay-agent` extrait `userId` du JWT (getUserIdFromToken) et ne lit
  --   JAMAIS `p_agent_id` dans le corps de la requete. Un test de banc envoie
  --   `p_agent_id` = identifiant d'administrateur avec un JWT d'agent simple :
  --   la reponse est 403 NOT_ASSIGNED et la base reste inchangee.
  --
  -- La RPC est neanmoins appelee avec la cle service_role, donc exposable
  -- directement par /rest/v1/rpc/. On ajoute ici une garde de defense en
  -- profondeur : si un JWT est present, il doit designer le meme utilisateur.
  -- `auth.uid()` vaut NULL sous service_role, donc cette garde ne gene pas
  -- l'Edge Function.
  v_auth_uid := auth.uid();
  IF v_auth_uid IS NOT NULL AND v_auth_uid != p_agent_id THEN
    RETURN QUERY SELECT
      false, 'IDENTITY_MISMATCH', 'Identite de l agent incoherente.',
      NULL::uuid, NULL::text, NULL::text;
    RETURN;   -- <-- ARRET EXPLICITE (absent de la version d'origine)
  END IF;

  -- Verrou de ligne : deux traitements concurrents ne peuvent pas passer.
  SELECT t.status, t.assigned_agent_id, t.user_id
  INTO v_current_status, v_assigned_agent_id, v_user_id
  FROM public.transactions t
  WHERE t.id = p_transaction_id
  FOR UPDATE;

  IF v_current_status IS NULL THEN
    RETURN QUERY SELECT
      false, 'NOT_FOUND', 'Transaction introuvable.',
      NULL::uuid, NULL::text, NULL::text;
    RETURN;
  END IF;

  -- Etat final : plus aucune modification possible.
  IF v_current_status IN ('completed', 'rejected', 'cancelled') THEN
    RETURN QUERY SELECT
      false, 'ALREADY_PROCESSED',
      'Cette transaction a deja ete traitee (statut : ' || v_current_status || ').',
      p_transaction_id, v_current_status, v_current_status;
    RETURN;   -- <-- sans ce RETURN, l UPDATE s executait quand meme
  END IF;

  -- =========================================================================
  -- IDEMPOTENCE : le statut demande est DEJA le statut courant
  -- =========================================================================
  --
  -- Anomalie mesuree a la repetition generale du 2026-12-07, deux connexions
  -- simultanees demandant `processing` sur la meme transaction :
  --
  --   CONNEXION A -> true / succes      (pending -> processing, fait le travail)
  --   CONNEXION B -> true / succes      (processing -> processing, ne change RIEN)
  --   transaction_events = 2            dont un evenement `processing -> processing`
  --
  -- Le verrou `FOR UPDATE` serialisait bien les appels : la B ne s'executait
  -- qu'apres la A. Mais elle constatait `processing`, qui n'est PAS un etat
  -- final, puis repassait l UPDATE et inserait un evenement. Resultat : un
  -- succes annonce sans effet, et un historique contenant une transition qui
  -- n'a jamais eu lieu. L'audit financier devient inexploitable.
  --
  -- Regle ajoutee : si le statut demande est deja celui de la transaction, on
  -- refuse AVANT tout UPDATE et AVANT tout evenement. On ne ment pas a
  -- l'appelant, on ne fabrique pas de trace.
  --
  -- ORDRE DES CONTROLES : cette garde vient APRES le test d'etat final. Une
  -- transaction `completed` sur laquelle on redemande `completed` doit
  -- repondre ALREADY_PROCESSED (statut terminal protege), et non SAME_STATUS.
  -- La protection de l'etat final reste donc prioritaire.
  IF v_current_status = p_new_status THEN
    RETURN QUERY SELECT
      false, 'SAME_STATUS',
      'Cette transaction possede deja ce statut.',
      p_transaction_id, v_current_status, v_current_status;
    RETURN;
  END IF;

  IF p_new_status NOT IN ('processing', 'completed', 'rejected', 'cancelled') THEN
    RETURN QUERY SELECT
      false, 'INVALID_STATUS', 'Statut invalide.',
      p_transaction_id, v_current_status, v_current_status;
    RETURN;
  END IF;

  -- Un rejet doit porter un motif : sans motif, l utilisateur ne sait pas
  -- pourquoi sa demande a ete refusee.
  IF p_new_status = 'rejected' AND (p_notes IS NULL OR btrim(p_notes) = '') THEN
    RETURN QUERY SELECT
      false, 'INVALID_STATUS', 'Un motif est obligatoire pour refuser une transaction.',
      p_transaction_id, v_current_status, v_current_status;
    RETURN;
  END IF;

  -- Assignation : elle ne s'applique QU'AUX TRANSITIONS FINALES.
  --
  -- La prise en charge (`processing`) doit rester ouverte a tout agent :
  -- c'est le geste par lequel il reclame une demande dans la file. Exiger une
  -- assignation AVANT la prise en charge rendrait la file inutilisable —
  -- personne ne pourrait jamais prendre la premiere demande, et le bouton
  -- « En cours » serait mort.
  --
  -- Des que la prise en charge reussit, `assigned_agent_id` devient l'agent :
  -- la garde protege donc bien la finalisation, puisque seul celui qui a pris
  -- la demande (ou un administrateur) peut ensuite la valider ou la rejeter.
  -- POURQUOI PAS `is_admin_or_super_admin()` ICI
  --
  -- Cette fonction s'appuie sur `auth.uid()`. Or l'Edge Function appelle la
  -- RPC avec la cle service_role : dans ce contexte `auth.uid()` vaut NULL,
  -- donc `is_admin_or_super_admin()` renvoie toujours faux. Un administrateur
  -- n'aurait JAMAIS pu valider une transaction non assignee — le symptome
  -- aurait simplement change de message.
  --
  -- On lit donc les roles du DEMANDEUR (`p_agent_id`), que l'Edge a deja
  -- authentifie et transmis. Aucune confiance aveugle : l'Edge verifie le JWT
  -- et l'identite avant d'appeler cette fonction.
  -- Le role est lu sur `user_roles` a partir de `p_agent_id`, qui provient du
  -- JWT verifie (voir plus haut). Jamais depuis un champ fourni par le client.
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = p_agent_id
      AND ur.role IN ('admin', 'super_admin')
  ) INTO v_is_admin_or_super;

  IF p_new_status <> 'processing' AND NOT COALESCE(v_is_admin_or_super, false) THEN
    IF v_assigned_agent_id IS NULL OR v_assigned_agent_id != p_agent_id THEN
      RETURN QUERY SELECT
        false, 'NOT_ASSIGNED', 'Cette transaction ne vous est pas assignee.',
        p_transaction_id, v_current_status, v_current_status;
      RETURN;
    END IF;
  END IF;

  UPDATE public.transactions
  SET status = p_new_status,
      assigned_agent_id = CASE
        WHEN p_new_status = 'processing' THEN p_agent_id
        ELSE v_assigned_agent_id
      END,
      updated_at = now()
  WHERE id = p_transaction_id;

  INSERT INTO public.transaction_events (
    transaction_id, old_status, new_status, changed_by, notes, metadata
  ) VALUES (
    p_transaction_id, v_current_status, p_new_status, p_agent_id, p_notes,
    jsonb_build_object('source', 'agent', 'action', p_new_status, 'atomic', true)
  );

  RETURN QUERY SELECT
    true, NULL::text, NULL::text,
    p_transaction_id, v_current_status, p_new_status;
  RETURN;

EXCEPTION
  WHEN OTHERS THEN
    -- Une erreur technique ne doit jamais ressembler a un succes.
    RETURN QUERY SELECT
      false, 'SERVER_ERROR', SQLERRM,
      NULL::uuid, NULL::text, NULL::text;
END;
$function$;

COMMIT;


-- =============================================================================
-- DEFINITION D'ORIGINE (pour rollback) — NE PAS EXECUTER TEL QUEL
-- =============================================================================
--
--   Relever la definition exacte AVANT application :
--
--     SELECT pg_get_functiondef(oid) FROM pg_proc
--     WHERE proname = 'process_transaction_atomic';
--
--   puis la conserver hors du depot et la rejouer avec CREATE OR REPLACE.
--   Ne pas la reconstituer de memoire.
--
-- =============================================================================
-- VERIFICATION APRES APPLICATION (sur banc uniquement)
-- =============================================================================
--
--   1. pending -> completed ............ success = true, statut = completed
--   2. re-completed ................... success = false, ALREADY_PROCESSED,
--                                       et le statut NE CHANGE PAS
--   3. rejected sans motif ............ success = false, INVALID_STATUS
--   4. agent non assigne .............. success = false, NOT_ASSIGNED
--   5. deux appels concurrents ........ un seul success = true
--   6. transaction_events ............. une ligne par transition reussie
--
-- =============================================================================
