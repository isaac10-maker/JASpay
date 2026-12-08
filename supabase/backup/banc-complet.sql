-- =============================================================================
-- BANC COMPLET — 10 tests exigés après correction SAME_STATUS
-- Base isolée. Aucune donnée réelle.
-- Sortie volontairement compacte : une ligne par assertion.
-- =============================================================================
\set ON_ERROR_STOP on
\pset footer off
\pset border 2

CREATE OR REPLACE PROCEDURE test_set_uid(uid uuid) LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claim.sub', uid::text, false);
END $$;

\set CLIENT '11111111-1111-1111-1111-111111111111'
\set AGENT  '22222222-2222-2222-2222-222222222222'
\set ADMIN  '33333333-3333-3333-3333-333333333333'

INSERT INTO profiles (id,email) VALUES (:'CLIENT','c@banc'),(:'AGENT','a@banc'),(:'ADMIN','d@banc') ON CONFLICT DO NOTHING;
INSERT INTO user_roles (user_id,role) VALUES (:'AGENT','agent'),(:'ADMIN','admin') ON CONFLICT DO NOTHING;

-- Jeu de transactions : une par scénario
DELETE FROM transactions WHERE transaction_reference LIKE 'BANC-%';
INSERT INTO transactions (id,user_id,transaction_reference,transaction_type,bookmaker_id,bookmaker_account_id,amount,phone_number,status,assigned_agent_id) VALUES
 ('e0000000-0000-0000-0000-000000000001',:'CLIENT','BANC-1','deposit',   '44444444-4444-4444-4444-444444444444','a',1000,'+226','pending',   :'AGENT'),
 ('e0000000-0000-0000-0000-000000000002',:'CLIENT','BANC-2','deposit',   '44444444-4444-4444-4444-444444444444','a',1000,'+226','processing',:'AGENT'),
 ('e0000000-0000-0000-0000-000000000003',:'CLIENT','BANC-3','deposit',   '44444444-4444-4444-4444-444444444444','a',1000,'+226','pending',   :'AGENT'),
 ('e0000000-0000-0000-0000-000000000004',:'CLIENT','BANC-4','deposit',   '44444444-4444-4444-4444-444444444444','a',1000,'+226','processing',:'AGENT'),
 ('e0000000-0000-0000-0000-000000000005',:'CLIENT','BANC-5','deposit',   '44444444-4444-4444-4444-444444444444','a',1000,'+226','completed', :'AGENT'),
 ('e0000000-0000-0000-0000-000000000006',:'CLIENT','BANC-6','withdrawal','44444444-4444-4444-4444-444444444444','a',1000,'+226','processing',:'AGENT'),
 ('e0000000-0000-0000-0000-000000000007',:'CLIENT','BANC-7','withdrawal','44444444-4444-4444-4444-444444444444','a',1000,'+226','processing',:'AGENT');

CALL test_set_uid(:'AGENT');

\echo ''
\echo '### TEST 1 — pending -> processing : SUCCES attendu'
SELECT success, coalesce(error_code,'(aucun)') AS code FROM process_transaction_atomic('e0000000-0000-0000-0000-000000000001','processing',:'AGENT');

\echo '### TEST 2 — processing -> processing : SAME_STATUS attendu'
SELECT success, coalesce(error_code,'(aucun)') AS code FROM process_transaction_atomic('e0000000-0000-0000-0000-000000000002','processing',:'AGENT');

\echo '### TEST 3 — pending -> pending : SAME_STATUS attendu'
SELECT success, coalesce(error_code,'(aucun)') AS code FROM process_transaction_atomic('e0000000-0000-0000-0000-000000000003','pending',:'AGENT');

\echo '### TEST 4 — processing -> completed : SUCCES attendu'
SELECT success, coalesce(error_code,'(aucun)') AS code FROM process_transaction_atomic('e0000000-0000-0000-0000-000000000004','completed',:'AGENT');

\echo '### TEST 5 — completed -> processing : ALREADY_PROCESSED attendu (priorite etat final)'
SELECT success, coalesce(error_code,'(aucun)') AS code FROM process_transaction_atomic('e0000000-0000-0000-0000-000000000005','processing',:'AGENT');

\echo '### TEST 5b — completed -> completed : ALREADY_PROCESSED et NON SAME_STATUS'
SELECT success, coalesce(error_code,'(aucun)') AS code FROM process_transaction_atomic('e0000000-0000-0000-0000-000000000005','completed',:'AGENT');

\echo '### TEST 6 — processing -> rejected AVEC motif : SUCCES attendu'
SELECT success, coalesce(error_code,'(aucun)') AS code FROM process_transaction_atomic('e0000000-0000-0000-0000-000000000006','rejected',:'AGENT','Preuve illisible');

\echo '### TEST 7 — rejet SANS motif : refus attendu'
SELECT success, coalesce(error_code,'(aucun)') AS code FROM process_transaction_atomic('e0000000-0000-0000-0000-000000000007','rejected',:'AGENT');

\echo ''
\echo '### AUCUN EVENEMENT POUR LES CAS SAME_STATUS (tests 2 et 3)'
SELECT 'evenements BANC-2 (doit etre 0) = '||count(*) FROM transaction_events e JOIN transactions t ON t.id=e.transaction_id WHERE t.transaction_reference='BANC-2';
SELECT 'evenements BANC-3 (doit etre 0) = '||count(*) FROM transaction_events e JOIN transactions t ON t.id=e.transaction_id WHERE t.transaction_reference='BANC-3';
SELECT 'statut BANC-2 (doit rester processing) = '||(SELECT status FROM transactions WHERE transaction_reference='BANC-2');
SELECT 'statut BANC-3 (doit rester pending) = '||(SELECT status FROM transactions WHERE transaction_reference='BANC-3');

\echo ''
\echo '### TEST 9 — aucune notification en double pour un rejeu'
SELECT 'notifications pour BANC-2 = '||count(*) FROM admin_notifications n JOIN transactions t ON t.id=n.transaction_id WHERE t.transaction_reference='BANC-2';
SELECT 'notifications pour BANC-5 = '||count(*) FROM admin_notifications n JOIN transactions t ON t.id=n.transaction_id WHERE t.transaction_reference='BANC-5';
