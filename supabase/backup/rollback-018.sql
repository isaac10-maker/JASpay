-- =============================================================================
-- ROLLBACK de la migration 018 — restauration de la fonction de PRODUCTION
-- =============================================================================
-- REGENERE le 2026-11-16 depuis `pg_get_functiondef()` de la base
-- `jaspay_restauration`, elle-meme restauree depuis la sauvegarde de schema
-- dont l'identite avec la production a ete prouvee (16/16 definitions
-- normalisees identiques, empreinte de contrainte/index/politique identique).
--
-- POURQUOI CE FICHIER A ETE REECRIT
--   La version precedente ne pouvait pas fonctionner :
--   1) il manquait le point-virgule terminal apres le tag $function$ : psql
--      avalait le `REVOKE` suivant dans la meme instruction -> erreur de syntaxe
--      sur `REVOKE`, et RIEN n'etait restaure ;
--   2) son corps n'etait PAS celui de la production : il contenait un bloc
--      `EXCEPTION WHEN OTHERS THEN ... RETURN QUERY SELECT false,'SERVER_ERROR',
--      SQLERRM, NULL, NULL, NULL` dont les NULL non types se resolvent en `text`
--      et non en `uuid`. Le handler echouait donc lui-meme avec
--      « structure of query does not match function result type ».
--      La fonction de production n'a AUCUN bloc EXCEPTION.
--
-- L'ACL, le proprietaire et SECURITY DEFINER sont restaures explicitement.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.process_transaction_atomic(p_transaction_id uuid, p_new_status text, p_agent_id uuid, p_notes text DEFAULT NULL::text)
 RETURNS TABLE(success boolean, error_code text, error_message text, transaction_id uuid, old_status text, new_status text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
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
END; $function$

;

-- Privileges et proprietaire releves en production.
REVOKE ALL ON FUNCTION public.process_transaction_atomic(uuid, text, uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.process_transaction_atomic(uuid, text, uuid, text)
  TO postgres, anon, authenticated, service_role;
ALTER FUNCTION public.process_transaction_atomic(uuid, text, uuid, text) OWNER TO postgres;

-- =============================================================================
-- VERIFICATION APRES ROLLBACK (a executer a part)
-- =============================================================================
--   SELECT (pg_get_functiondef('public.process_transaction_atomic(uuid,text,uuid,text)'::regprocedure)
--           ILIKE '%SAME_STATUS%') AS contient_same_status;   -- doit etre false
--   -- Comparer l'empreinte NORMALISEE : PostgreSQL reformate le corps selon la
--   -- version, donc md5() brut differe forcement d'un serveur a l'autre.
--   SELECT md5(regexp_replace(pg_get_functiondef(
--            'public.process_transaction_atomic(uuid,text,uuid,text)'::regprocedure),
--            '\s+','','g'))
--          = '0d48dc7b3bf5cb883b5b71115191ef92' AS identique_a_la_production;  -- doit etre true
