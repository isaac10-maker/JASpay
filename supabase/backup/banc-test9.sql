-- TEST 9 renforce : REJEU d'une transition REUSSIE.
-- Question posee : si l'agent rejoue exactement la demande qui a deja reussi,
-- la base fabrique-t-elle un second evenement ou une seconde notification ?
-- Attendu : NON. SAME_STATUS, et compteurs strictement identiques.
\set ON_ERROR_STOP on
\pset footer off
\pset border 2

DELETE FROM admin_notifications WHERE transaction_id = 'e0000000-0000-0000-0000-000000000009';
DELETE FROM transaction_events   WHERE transaction_id = 'e0000000-0000-0000-0000-000000000009';
DELETE FROM transactions         WHERE id = 'e0000000-0000-0000-0000-000000000009';

INSERT INTO transactions (id,user_id,transaction_reference,transaction_type,bookmaker_id,bookmaker_account_id,amount,phone_number,status,assigned_agent_id) VALUES
 ('e0000000-0000-0000-0000-000000000009','11111111-1111-1111-1111-111111111111','BANC-9','deposit','44444444-4444-4444-4444-444444444444','a',1000,'+226','pending','22222222-2222-2222-2222-222222222222');

CALL test_set_uid('22222222-2222-2222-2222-222222222222');

\echo '### 9a — premiere soumission : SUCCES attendu'
SELECT success, coalesce(error_code,'(aucun)') AS code FROM process_transaction_atomic('e0000000-0000-0000-0000-000000000009','processing','22222222-2222-2222-2222-222222222222');

-- Photo des compteurs APRES le premier traitement.
CREATE TEMP TABLE snap AS
SELECT (SELECT count(*) FROM transaction_events WHERE transaction_id='e0000000-0000-0000-0000-000000000009') AS evt,
       (SELECT count(*) FROM admin_notifications WHERE transaction_id='e0000000-0000-0000-0000-000000000009') AS notif;

\echo '### 9b — REJEU de la demande identique : SAME_STATUS attendu'
SELECT success, coalesce(error_code,'(aucun)') AS code FROM process_transaction_atomic('e0000000-0000-0000-0000-000000000009','processing','22222222-2222-2222-2222-222222222222');

\echo '### 9c — REJEU une 3e fois (triple clic) : SAME_STATUS encore'
SELECT success, coalesce(error_code,'(aucun)') AS code FROM process_transaction_atomic('e0000000-0000-0000-0000-000000000009','processing','22222222-2222-2222-2222-222222222222');

\echo '### 9d — compteurs : avant/apres doivent etre IDENTIQUES'
SELECT 'evenements  '||snap.evt||' -> '||(SELECT count(*) FROM transaction_events WHERE transaction_id='e0000000-0000-0000-0000-000000000009')
       ||'  '||CASE WHEN snap.evt = (SELECT count(*) FROM transaction_events WHERE transaction_id='e0000000-0000-0000-0000-000000000009') THEN 'INCHANGE ✓' ELSE 'AUGMENTE ✗' END AS evenements
  FROM snap;
SELECT 'notifications '||snap.notif||' -> '||(SELECT count(*) FROM admin_notifications WHERE transaction_id='e0000000-0000-0000-0000-000000000009')
       ||'  '||CASE WHEN snap.notif = (SELECT count(*) FROM admin_notifications WHERE transaction_id='e0000000-0000-0000-0000-000000000009') THEN 'INCHANGE ✓' ELSE 'AUGMENTE ✗' END AS notifications
  FROM snap;

\echo '### 9e — etat final : processing, et un seul evenement dans l historique'
SELECT 'statut = '||status FROM transactions WHERE id='e0000000-0000-0000-0000-000000000009';
SELECT 'historique = '||count(*)||' ligne(s) dont '||count(*) FILTER (WHERE old_status='pending' AND new_status='processing')||' transition(s) pending->processing'
  FROM transaction_events WHERE transaction_id='e0000000-0000-0000-0000-000000000009';
