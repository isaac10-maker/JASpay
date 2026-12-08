#!/bin/bash
# Test 8 : DEUX CONNEXIONS POSTGRESQL INDEPENDANTES, MEME DEMANDE, SYNCHRONISATION REELLE.
#
# Synchronisation par verrous consultatifs croises (barriere a deux) :
#   - la session A prend le verrou 9001 puis attend le 9002 ;
#   - la session B prend le verrou 9002 puis attend le 9001.
# Aucune des deux ne peut avancer avant que l'autre soit arrivee : les deux
# appels a process_transaction_atomic partent donc au MEME instant, sans
# dependre de la vitesse de demarrage des processus. C'est ce qui manquait au
# premier montage, ou un simple `&` laissait les appels se succeder.
export PGHOST=/home/user/.pgdata PGPORT=55432 PGUSER=postgres
P=/home/user/.pgroot/usr/lib/postgresql/17/bin/psql
AGENT='22222222-2222-2222-2222-222222222222'
TX='f0000000-0000-0000-0000-000000000001'

$P -d jaspay_repetition -q -c "DELETE FROM transaction_events WHERE transaction_id='$TX'; DELETE FROM transactions WHERE id='$TX';" 2>/dev/null
$P -d jaspay_repetition -q -c "INSERT INTO transactions (id,user_id,transaction_reference,transaction_type,bookmaker_id,bookmaker_account_id,amount,phone_number,status,assigned_agent_id) VALUES ('$TX','11111111-1111-1111-1111-111111111111','TEST-SYNC','deposit','44444444-4444-4444-4444-444444444444','a',1000,'+226','pending','$AGENT');" 2>/dev/null

BARRIERE_A="SELECT pg_advisory_lock(9001); SELECT pg_advisory_lock(9002);"
BARRIERE_B="SELECT pg_advisory_lock(9002); SELECT pg_advisory_lock(9001);"

($P -d jaspay_repetition -tAc "$BARRIERE_A SELECT 'CONNEXION A -> '||success||' / '||coalesce(error_code,'succes') FROM process_transaction_atomic('$TX','processing','$AGENT'); SELECT pg_advisory_unlock_all();" 2>&1 | grep CONNEXION) &
($P -d jaspay_repetition -tAc "$BARRIERE_B SELECT 'CONNEXION B -> '||success||' / '||coalesce(error_code,'succes') FROM process_transaction_atomic('$TX','processing','$AGENT'); SELECT pg_advisory_unlock_all();" 2>&1 | grep CONNEXION) &
wait

echo "--- statut final ---"
$P -d jaspay_repetition -tAc "SELECT 'statut = '||status FROM transactions WHERE id='$TX';"
echo "--- EXACTEMENT un evenement attendu ---"
$P -d jaspay_repetition -tAc "SELECT 'transaction_events = '||count(*) FROM transaction_events WHERE transaction_id='$TX';"
echo "--- historique detaille ---"
$P -d jaspay_repetition -c "SELECT old_status, new_status FROM transaction_events WHERE transaction_id='$TX';"
