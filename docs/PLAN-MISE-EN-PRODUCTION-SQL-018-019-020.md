# Plan de mise en production — corrections SQL 018 / 019 / 020

**Statut : PLAN. Aucune migration n'a été appliquée. Aucune Edge Function n'a été déployée.**
**Date :** 7 décembre 2026
**Autorisation requise :** distincte de la phase 2. Le propriétaire doit donner un GO explicite avant chaque étape.

---

## 1. Pourquoi ce document existe

Le traitement financier **en production n'est pas corrigé**. Ce n'est pas une
nuance de rédaction : c'est un défaut démontré, sur un chemin d'argent réel.
Tant que 018 n'est pas appliquée, il serait faux de dire que JASpay sécurise
ses transactions finales.

Trois fichiers de migration existent dans le dépôt, tous marqués
**PROPOSITION** et **jamais appliqués** :

| Migration | Objet | Effet si non appliquée |
|---|---|---|
| `018_fix_process_transaction_atomic_proposition.sql` | `RETURN;` explicites, garde `IDENTITY_MISMATCH` | **Une transaction finale peut être remodifiée.** Un rejet peut redevenir `completed`. |
| `019_realtime_transactions_proposition.sql` | Ajout de `transactions` à la publication `supabase_realtime` | Aucun événement émis : les abonnements Realtime ne reçoivent **rien**. |
| `020_admin_notifications_proposition.sql` | Tables et politiques des notifications admin | Les notifications administratives ciblées sont muettes. |

### Le défaut de 018, en une phrase

En PL/pgSQL, `RETURN QUERY` **n'arrête pas** l'exécution : il ajoute une ligne
au résultat et l'exécution continue. Sans `RETURN;` explicite, la fonction
enchaîne tous ses contrôles puis exécute son `UPDATE` final **dans tous les
cas**. Relevé en lecture seule : la définition de production ne contient
**aucun** `RETURN;`.

Démonstration consignée dans l'en-tête de 018, sur base isolée, dans une
transaction annulée par `ROLLBACK` :

| Appel sur une transaction déjà `completed`, avec `p_new_status = 'processing'` | | |
|---|---|---|
| `success` | `error_code` | statut réel après |
| `f` | `ALREADY_PROCESSED` | `completed` ← le refus est bien émis… |
| `t` | *(null)* | `processing` ← …et le succès aussi |

**Conséquence : le statut est passé à `processing`.** Une transaction finale a
été rouverte. C'est précisément ce que l'exigence « un état final n'est plus
modifiable » interdit.

### Ce que la phase 2 ne corrige pas

Le frontend peut afficher honnêtement un statut, séparer un avertissement d'une
erreur, et ne jamais présenter une erreur PostgreSQL comme un refus métier.
**Il ne peut pas empêcher la base de réécrire un statut déjà final.** Seule 018
le peut. Aucun travail d'interface ne remplace cette correction.

---

## 2. Prérequis avant toute application

- [ ] **Sauvegarde complète** de la base de production (`pg_dump`), horodatée, restaurée une fois à blanc pour vérifier qu'elle est exploitable.
- [ ] Confirmation que `pg_publication_tables` ne contient toujours aucune ligne (019).
- [ ] Confirmation que la définition de production de `process_transaction_atomic` ne contient aucun `RETURN;` (018).
- [ ] **Fenêtre de faible activité** : les migrations posent des verrous sur `transactions`.
- [ ] Point de retour noté : déploiement Vercel `dpl_J7C1MWoLMsbkzorpQSnjVdcEzs6p` (SHA `8c97aad`) — à repointer si le comportement se dégrade.
- [ ] Un humain disponible pour surveiller les 30 premières minutes.

---

## 3. Ordre d'application et dépendances

```
018 (RPC)  ──►  redéploiement Edge jaspay-agent  ──►  tests
019 (Realtime)  ──►  (indépendant du frontend)
020 (notifications admin)  ──►  nécessite le hook useAdminNotifications côté client (commit af6545a)
```

**018 doit précéder le redéploiement de l'Edge Function.** L'Edge normalise
aujourd'hui un résultat multiple ; si l'Edge est déployé avant la correction
SQL, il continuera de recevoir plusieurs lignes et de choisir arbitrairement.
Dans l'ordre inverse, chaque étape est vérifiable isolément.

**020 dépend du client.** La table peut être créée sans risque, mais les
notifications ne s'afficheront que si `client/src/hooks/useAdminNotifications.js`
(ajouté par `af6545a`) est déployé. Cet ordre-là n'a pas d'incidence sur
l'argent : on peut appliquer 020 puis livrer le frontend.

---

## 4. Procédure recommandée, étape par étape

### Étape 0 — Répétition générale sur base isolée

Appliquer 018, 019, 020 sur la base `jaspay_revue` (déjà utilisée pour la
démonstration), puis rejouer les scénarios du banc de test. **Ne pas passer à
l'étape suivante si un scénario diverge.**

### Étape 1 — 018, en transaction explicite

```sql
BEGIN;
\i supabase/migrations/018_fix_process_transaction_atomic_proposition.sql

-- Vérification immédiate DANS la transaction
SELECT proname, prosrc LIKE '%RETURN;%' AS a_un_return
FROM pg_proc WHERE proname = 'process_transaction_atomic';

-- Si le résultat n''est pas celui attendu : ROLLBACK;
COMMIT;
```

**Critère de réussite :** `a_un_return = t` pour la fonction.

### Étape 2 — Tests 018 (sur une transaction de test, jamais réelle)

| Scénario | Attendu |
|---|---|
| Appel sur transaction `completed` → `processing` | `success = false`, `error_code = ALREADY_PROCESSED`, statut **inchangé** |
| Appel avec `p_agent_id` contredisant `auth.uid()` | `IDENTITY_MISMATCH`, aucune écriture |
| Appel légitime `pending` → `completed` | `success = true`, une seule ligne de résultat |
| Double appel concurrent | un seul succès, l'autre refusé |

**Si le premier scénario échoue, arrêt immédiat et `ROLLBACK`.**

### Étape 3 — Redéploiement Edge `jaspay-agent`

Uniquement si l'étape 2 est verte. **Autorisation distincte requise.**

### Étape 4 — 019 Realtime

```sql
ALTER PUBLICATION supabase_realtime ADD TABLE public.transactions;
SELECT * FROM pg_publication_tables WHERE pubname = 'supabase_realtime';
```

**Critère de réussite :** une ligne pour `transactions`. Réversible par
`DROP TABLE ... FROM PUBLICATION`.

### Étape 5 — 020 notifications admin

Appliquer le fichier, puis vérifier que les politiques RLS ne laissent lire que
les notifications du rôle concerné. Tester avec un compte admin de
l'environnement isolé.

### Étape 6 — Surveillance

30 minutes : erreurs Edge, files de notifications, aucune transaction finale
remodifiée. Journal des appels `process_transaction_atomic` avec code d'erreur.

---

## 5. Plan de retour arrière

| Étape | Retour arrière |
|---|---|
| 018 | `rollback` : restaurer la définition précédente de la fonction (à extraire **avant** application et à consigner ici). |
| Edge | Redéployer la version précédente depuis son déploiement Supabase. |
| 019 | `ALTER PUBLICATION supabase_realtime DROP TABLE public.transactions;` |
| 020 | `DROP TABLE` des tables créées, après export. |
| Frontend | Repointer `jaspay.vercel.app` sur `dpl_J7C1MWoLMsbkzorpQSnjVdcEzs6p` (`8c97aad`). |

**La définition actuelle de la fonction doit être extraite et sauvegardée
AVANT l'étape 1** — c'est le seul retour arrière propre pour la RPC.

---

## 6. Ce que je ne ferai pas

- Appliquer une migration sans GO explicite.
- Déployer l'Edge Function sans GO explicite.
- Tester avec une transaction réelle, même d'un montant minime.
- Présenter le traitement financier comme sécurisé tant que 018 n'est pas en
  production.

---

## 7. Formulation exacte à retenir pour la communication

> Le frontend de JASpay affiche désormais honnêtement l'état des transactions et
> ne confond plus un avertissement avec une erreur. **La protection des états
> finaux côté base reste à activer** : la migration 018 est prête, testée sur
> base isolée, mais n'est pas appliquée en production.
