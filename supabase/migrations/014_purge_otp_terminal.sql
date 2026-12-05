-- =============================================================================
-- JASpay — Migration 014 : purge de l'OTP bookmaker a l'etat terminal
-- =============================================================================
--
-- ETAT DE CE FICHIER : proposition soumise a revue.
--   * N'A PAS ETE APPLIQUEE EN PRODUCTION.
--   * Aucune donnee, aucun privilege, aucun secret modifie en production.
--   * A tester sur base isolee avant toute application.
--
-- OBJET
--
--   `transactions.bookmaker_otp_code` contient un code a usage unique emis par
--   le bookmaker pour authentifier une demande de retrait en especes. Ce code
--   a une duree de vie courte chez le bookmaker, mais il restait stocke
--   indefiniment dans la base, en clair, y compris sur des transactions
--   terminees depuis des mois.
--
--   Une fois la transaction arrivee a un etat TERMINAL (completed, rejected,
--   cancelled), l'OTP n'a plus aucune utilite operationnelle : l'agent a deja
--   honore ou refuse le retrait. Le conserver n'apporte que du risque.
--
-- CE QUE FAIT CETTE MIGRATION
--
--   1. Elle remplace `process_transaction_atomic` par une version identique,
--      a une seule difference pres : a l'etat terminal, elle remet
--      `bookmaker_otp_code` a NULL dans la meme instruction UPDATE que le
--      changement de statut. La purge est donc atomique : elle ne peut pas
--      etre perdue si l'appel suivant echoue.
--
--   2. Elle purge les OTP deja presents sur les transactions terminales
--      existantes. Cette partie est IDEMPOTENTE : la relancer ne change rien.
--
-- CE QUE CETTE MIGRATION NE FAIT PAS
--
--   * Elle ne touche ni aux roles, ni aux triggers, ni aux politiques RLS.
--   * Elle ne modifie pas la signature de la fonction : les appelants
--     (jaspay-agent) continuent de l'appeler sans changement.
--   * Elle ne purge PAS l'OTP d'une transaction encore en cours : l'agent en a
--     besoin tant qu'il n'a pas traite la demande.
--
-- ATTENTION — DEPENDANCE
--
--   Cette migration suppose que `process_transaction_atomic` existe deja, telle
--   que creee par la migration 005. Si la fonction est absente, le CREATE OR
--   REPLACE la CREERAIT avec cette seule definition, ce qui serait incomplet.
--   Le bloc de verification ci-dessous interrompt donc la migration dans ce
--   cas plutot que de produire une fonction tronquee.
-- =============================================================================

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'process_transaction_atomic'
  ) THEN
    RAISE EXCEPTION
      'MIGRATION 014 INTERROMPUE : process_transaction_atomic est absente. Appliquez la migration 005 avant la 014.';
  END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 1. Purge des OTP sur les transactions deja terminales (idempotent)
-- -----------------------------------------------------------------------------

UPDATE public.transactions
SET bookmaker_otp_code = NULL
WHERE status IN ('completed', 'rejected', 'cancelled')
  AND bookmaker_otp_code IS NOT NULL;

-- -----------------------------------------------------------------------------
-- 2. Remplacement de la fonction atomique
--
--    La seule difference avec la version de la migration 005 est le bloc
--    `bookmaker_otp_code = CASE ...` ajoute a l'UPDATE.
--
--    Aucun antislash dans ce fichier : les caracteres sensibles sont ecrits
--    sans echappement, conformement a la regle du projet.
-- -----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.process_transaction_atomic(
  p_transaction_id UUID,
  p_new_status TEXT,
  p_agent_id UUID,
  p_notes TEXT DEFAULT NULL
)
RETURNS TABLE (
  success BOOLEAN,
  error_code TEXT,
  error_message TEXT,
  transaction_id UUID,
  old_status TEXT,
  new_status TEXT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $fonction$
DECLARE
  v_current_status TEXT;
  v_assigned_agent_id UUID;
  v_user_id UUID;
  v_is_admin_or_super BOOLEAN;
  v_auth_uid UUID;
BEGIN
  v_auth_uid := auth.uid();

  -- Coherence de l'appelant : si un contexte utilisateur existe, il doit
  -- correspondre a l'agent annonce.
  IF v_auth_uid IS NOT NULL AND v_auth_uid != p_agent_id THEN
    RETURN QUERY SELECT
      false, 'IDENTITY_MISMATCH', 'Invalid agent identity.',
      NULL, NULL::TEXT, NULL::TEXT;
    RETURN;
  END IF;

  SELECT status, assigned_agent_id, user_id
  INTO v_current_status, v_assigned_agent_id, v_user_id
  FROM public.transactions
  WHERE id = p_transaction_id
  FOR UPDATE;

  IF v_current_status IS NULL THEN
    RETURN QUERY SELECT
      false, 'NOT_FOUND', 'Transaction introuvable.',
      p_transaction_id, NULL::TEXT, NULL::TEXT;
    RETURN;
  END IF;

  -- Etat terminal : plus aucune transition possible.
  IF v_current_status IN ('completed', 'rejected', 'cancelled') THEN
    RETURN QUERY SELECT
      false, 'ALREADY_PROCESSED', 'Cette transaction a deja ete traitee.',
      p_transaction_id, v_current_status, v_current_status;
    RETURN;
  END IF;

  IF p_new_status NOT IN ('processing', 'completed', 'rejected', 'cancelled') THEN
    RETURN QUERY SELECT
      false, 'INVALID_STATUS', 'Statut cible invalide.',
      p_transaction_id, v_current_status, v_current_status;
    RETURN;
  END IF;

  SELECT public.is_admin_or_super_admin() INTO v_is_admin_or_super;

  IF NOT COALESCE(v_is_admin_or_super, false) THEN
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
      -- Purge de l'OTP a l'etat terminal. L'agent a alors termine : le code a
      -- usage unique n'a plus d'objet et ne doit pas rester en base.
      bookmaker_otp_code = CASE
        WHEN p_new_status IN ('completed', 'rejected', 'cancelled') THEN NULL
        ELSE bookmaker_otp_code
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
    true, NULL::TEXT, NULL::TEXT,
    p_transaction_id, v_current_status, p_new_status;

EXCEPTION
  WHEN OTHERS THEN
    RETURN QUERY SELECT
      false, 'SERVER_ERROR', SQLERRM,
      p_transaction_id, NULL::TEXT, NULL::TEXT;
END;
$fonction$;

-- Les privileges de la version 005 sont conserves : execution reservee au
-- service_role, jamais au client.
REVOKE ALL ON FUNCTION public.process_transaction_atomic(UUID, TEXT, UUID, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.process_transaction_atomic(UUID, TEXT, UUID, TEXT) FROM anon;
REVOKE ALL ON FUNCTION public.process_transaction_atomic(UUID, TEXT, UUID, TEXT) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.process_transaction_atomic(UUID, TEXT, UUID, TEXT) TO service_role;

-- =============================================================================
-- Fin de la migration 014
-- =============================================================================
