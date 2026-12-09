# Dossier de mise en production — migrations 018 / 019 / 020

**Statut : PRÊT À EXÉCUTER, NON EXÉCUTÉ.**
Chaque étape exige un GO explicite du propriétaire. Aucune opération de production
n'a été effectuée pour produire ce dossier.

Date de préparation : 2026-11-16
Projet Supabase : `gdnluwetyoejfqaeoioa` (« JASpay », eu-west-1, PostgreSQL 17.12)
Branche de livraison : `integration/stadium-phase2` @ **`4a3f008`**
Production actuelle : Vercel sur `8c97aad` — **inchangée**

---

## 0. Avertissement à lire avant tout

**La production n'est pas sécurisée aujourd'hui.** La fonction
`process_transaction_atomic` qui y est déployée **ne contient pas** la garde
`SAME_STATUS`. Le défaut de double soumission existe donc toujours : deux clics
simultanés produisent un succès fictif et un événement d'historique qui n'a jamais
eu lieu. Ce dossier prépare la correction ; il ne la réalise pas. Tant que l'étape 2
n'est pas terminée et vérifiée, aucune communication ne doit présenter le traitement
financier comme sécurisé.

---

## 1. SHA et fichiers concernés

### 1.1 Migrations SQL

| Fichier | SHA-256 | Rôle |
|---|---|---|
| `supabase/migrations/018_fix_process_transaction_atomic_proposition.sql` | `310a6d1d8a9c35a6c504047b78473c96c9e4a8755591176687d4d3d86e29939b` | garde `SAME_STATUS` + handler `SERVER_ERROR` typé |
| `supabase/migrations/019_realtime_transactions_proposition.sql` | `13b60f8d44215e9bd8839891926ef45ce93f9bb9e567a647ee09dae8f0f7a2fe` | `transactions` → publication `supabase_realtime` |
| `supabase/migrations/020_admin_notifications_proposition.sql` | `4ebea2aeadef5195d878510da010852ad6d74fcc2dda90e677fa8df365055b3b` | table + trigger + politiques + `GRANT UPDATE (read_at)` |

### 1.2 Retour arrière

| Fichier | SHA-256 |
|---|---|
| `supabase/backup/rollback-018.sql` | `87c525e3959e95d231e724bdbca35d25a7fcda0d8323621afb2e3d0a3d6edef4` |

Les rollbacks de 019 et 020 sont **en commentaire en tête de leur propre migration**
(bloc `ROLLBACK`), volontairement : ils sont ainsi versionnés avec la migration
qu'ils annulent. Contenu :

```sql
-- 019 : ALTER PUBLICATION supabase_realtime DROP TABLE public.transactions;
-- 020 : DROP TRIGGER IF EXISTS trg_admin_notifications ON public.transactions;
--       DROP FUNCTION IF EXISTS public.notifier_admin_transaction();
--       DROP TABLE IF EXISTS public.admin_notifications;
```

### 1.3 Code applicatif

| Fichier | SHA-256 | État |
|---|---|---|
| `supabase/functions/jaspay-agent/index.js` | `cb8212c69bd57faa17270a5c3d9dc531323be2d8679c07a9612285669e68567f` | dans le dépôt, **non déployé** |
| `client/src/pages/AdminTransactions.jsx` | `f129de6e571d584141b88a06edf11646e05eefadb8b9581b19d88db7a48d9047` | dans le dépôt, **non déployé** |
| `client/src/hooks/useAdminNotifications.js` | `79aa9554ec2d18dadcefff2887a27a47822f88ffb2a7e902ec7b7449a44c1086` | dans le dépôt, **non déployé** |
| `client/src/lib/edgeFunctions.js` | `8d7677d544cbbe6485f89dcfecb628fac3879ac28698cc72a285008c111fbb1c` | dans le dépôt, **non déployé** |

Commit de livraison : `4a3f008c4452333fb9b3ad14a975827022133932`

---

## 2. ⚠️ Écart critique : l'Edge déployée est plus ancienne que le dépôt

Le relevé de la fonction **réellement déployée** (version 5) révèle qu'elle
correspond à un état du code **antérieur** à `8c97aad` — un état où la lecture du
résultat RPC n'était pas encore normalisée. Sa branche d'échec fait :

```js
if (!data || !data.success) {          // `data` est un TABLEAU (RETURNS TABLE)
  const status =
    data?.error_code === 'ALREADY_PROCESSED' ? 409 : ...
```

Or PostgREST renvoie un **tableau** pour une `RETURNS TABLE`. `data.success` est donc
toujours `undefined`, et `data?.error_code` toujours `undefined`.

### 2.1 Conséquence en production aujourd'hui

| Situation réelle | Réponse actuelle de l'Edge déployée |
|---|---|
| Transition réussie | `success: true`, HTTP 200 — par chance correcte |
| Transaction déjà traitée | HTTP **400** au lieu de 409, **sans `code`** |
| Statut invalide | HTTP 400, **sans `code`** |
| Identité incohérente | HTTP 400, **sans `code`** |

Le `code` n'étant jamais transmis, `AdminTransactions.jsx` (déployé, lui aussi
ancien) n'a **aucun moyen** de distinguer les causes — d'où le message générique
historique « Révocation refusée ». **Ce n'est pas un défaut de 018** : c'est l'état
actuel de la production, et c'est l'étape 3 qui le corrige.

### 2.2 Ce que le déploiement de l'Edge changerait

`08bc2b8 → 4a3f008` représente **+139 / −15 lignes** dans `index.js`, dont :

- normalisation `Array.isArray(data)` du résultat RPC ;
- `etatReel()` : relecture du statut en base après un refus ;
- `EMPTY_RESULT` (502) et `AMBIGUOUS_RESULT` (502) ;
- table `MESSAGES` / `STATUTS` : un message et un statut HTTP **par code** ;
- **`SAME_STATUS` → 409** et son message informatif.

### 2.3 Compatibilité vérifiée avec la RPC corrigée

La signature d'appel est **identique** entre la version déployée et la version
livrée — vérifié par comparaison :

```
p_transaction_id, p_new_status, p_agent_id, p_notes
```

La migration 018 **ne change pas la signature** de `process_transaction_atomic`
(mêmes paramètres, même `RETURNS TABLE`, même `SECURITY DEFINER`, même
`search_path`). Elle ne change que le corps. **L'ancienne Edge reste donc
fonctionnelle après 018** — elle ne saura simplement pas exploiter `SAME_STATUS`,
qu'elle traduira en 400 générique. C'est dégradé, pas cassé.

**Conséquence pour l'ordonnancement :** l'Edge peut être déployée avant ou après 018
sans rupture. L'ordre recommandé place l'Edge **après** 018 pour que le premier
appel réel bénéficie déjà du bon code HTTP.

### 2.4 Retour arrière de l'Edge

Le code déployé actuel doit être sauvegardé **avant** remplacement. Deux moyens :

1. **Par le dépôt (recommandé)** : `git show 08bc2b8:supabase/functions/jaspay-agent/index.js`
   — cette version reproduit le comportement déployé. À vérifier par
   `deno check` avant tout usage.
2. **Par la plateforme** : conserver la réponse `get_edge_function` (version 5,
   `updated_at` 1795657240436) comme référence d'intégrité.

Retour arrière = redéployer le fichier de (1). Aucune donnée n'est affectée par un
changement d'Edge : c'est du code sans état.

---

## 3. Dépendances entre étapes

```
sauvegarde complète ──> 018 ──> Edge ──> 019 ──> 020 ──> frontend
        │                │                            │
        │                └── rollback-018.sql         └── rollback 020
        └── si absente : NE PAS COMMENCER
```

| Étape | Dépend de | Justification |
|---|---|---|
| 018 | sauvegarde complète | remplace une fonction financière : sans point de retour, pas de GO |
| Edge | aucune (technique) — placée après 018 par choix | voit `SAME_STATUS` dès le premier appel |
| 019 | aucune | ajoute une table à une publication |
| 020 | 019 **non**, mais l'ordre `019 → 020` est conservé | 020 crée le trigger qui alimente la cloche ; 019 n'y touche pas |
| frontend | 020 + Edge | `useAdminNotifications` lit `admin_notifications` ; `AdminTransactions` lit `code` |

**Aucune migration ne modifie une ligne existante.** 018 remplace un corps de
fonction, 019 une appartenance à une publication, 020 crée des objets neufs. Le
risque de perte de données est donc nul — mais le risque de *comportement* ne l'est
pas, et c'est ce que les contrôles mesurent.

---

## 4. Ordre de livraison

### Étape 0 — PRÉREQUIS BLOQUANTS (aucune action de production)

| # | Prérequis | État |
|---|---|---|
| 0.1 | Sauvegarde complète de production **téléchargée** | ❌ **non fournie** |
| 0.2 | Restauration de cette sauvegarde **vérifiée** dans une instance isolée | ❌ **non faite** |
| 0.3 | Confirmation écrite du propriétaire sur 0.1 et 0.2 | ❌ **attendu** |
| 0.4 | Photo « avant » archivée (requête §5, étape 0) | à faire |
| 0.5 | Fenêtre de faible activité choisie | à décider |

> **Sans 0.1 à 0.3, les étapes suivantes ne doivent pas commencer.** Le forfait Free
> ne fournit pas de sauvegardes automatiques : c'est précisément la raison de ce
> prérequis.

### Étape 1 — 018 (correction `SAME_STATUS`)

```bash
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 \
  -f supabase/migrations/018_fix_process_transaction_atomic_proposition.sql
```

- `ON_ERROR_STOP=1` est **obligatoire** : la migration est encadrée par
  `BEGIN; … COMMIT;`, une erreur doit annuler l'ensemble.
- Contrôle : §5, étape 1.
- **STOP** si `same_status_present` n'est pas `true` ou si l'ACL a changé.

### Étape 2 — Edge `jaspay-agent`

```bash
supabase functions deploy jaspay-agent --project-ref gdnluwetyoejfqaeoioa
```

- Contrôle : §5, étape 4 (comportement HTTP).
- **STOP** si un `SAME_STATUS` ne renvoie pas 409.

### Étape 3 — 019 (Realtime)

```bash
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 \
  -f supabase/migrations/019_realtime_transactions_proposition.sql
```

- Idempotente : `IF NOT EXISTS` sur `pg_publication_tables`.
- Contrôle : §5, étape 2.

### Étape 4 — 020 (notifications)

```bash
psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1 \
  -f supabase/migrations/020_admin_notifications_proposition.sql
```

- Contrôle : §5, étape 3 — **c'est l'étape la plus sensible** (privilèges).
- **STOP** si `update_table_interdit` n'est pas `true`.

### Étape 5 — frontend

Déploiement Vercel du commit `4a3f008` (ou du commit applicatif équivalent).

- Contrôle : §6.4.

---

## 5. Requêtes de vérification

Fichier exécutable : **`supabase/backup/CONTROLES-POST-MIGRATION.sql`**
(lecture seule, compatible PostgREST, testé sur deux états).

Valeurs attendues, **mesurées** sur la base de répétition fidèle :

| Contrôle | Avant 018 | Après 018 |
|---|---|---|
| `same_status_present` | `false` | `true` |
| `empreinte_rpc` (normalisée) | `0d48dc7b…91ef92` | `57699f6b…1b8a` |
| `proprietaire` | `postgres` | `postgres` |
| `security_definer` | `true` | `true` |
| `handler_technique_present` | `false` | `true` |
| `transactions_dans_publication` | `0` | `1` (après 019) |
| `table_notifications` | `ABSENTE` | `admin_notifications` |
| `update_table_interdit` | — | `true` |
| `update_read_at_permis` | — | `true` |
| `insert_interdit` / `delete_interdit` | — | `true` / `true` |
| `anon_sans_privilege` | — | `true` |
| `doublons_destinataire` | — | `0` |
| `evenements_sans_transition` | `0` | `0` |

---

## 6. Retour arrière

### 6.1 SQL

| Composant | Commande | Testé ? |
|---|---|---|
| 020 | `DROP TRIGGER IF EXISTS trg_admin_notifications ON public.transactions;`<br>`DROP FUNCTION IF EXISTS public.notifier_admin_transaction();`<br>`DROP TABLE IF EXISTS public.admin_notifications;` | ✅ le 2026-11-16, sur base isolée |
| 019 | `ALTER PUBLICATION supabase_realtime DROP TABLE public.transactions;` | ✅ |
| 018 | `psql -f supabase/backup/rollback-018.sql` | ✅ |

**Preuve du cycle complet** (exécutée sur la base de répétition) :
`rollback 018 + 019 + 020 → réapplication 018 + 019 + 020` → `SAME_STATUS` de
nouveau présent, table de notifications recréée, `transactions` republiée, et **les
10 tests toujours verts**.

**Défaut corrigé au passage :** la version précédente de `rollback-018.sql` était
inutilisable (point-virgule manquant après `$function$`, et corps différent de la
production avec un bloc `EXCEPTION` aux `NULL` non typés). Elle est régénérée depuis
`pg_get_functiondef()` et sa fidélité est prouvée par empreinte normalisée.

### 6.2 Edge

Redéployer `git show 08bc2b8:supabase/functions/jaspay-agent/index.js`.
Aucune donnée affectée.

### 6.3 Vérification que le handler technique fonctionne (018)

À exécuter **dans une transaction annulée**, jamais laissée en place :

```sql
BEGIN;
ALTER TABLE public.transaction_events RENAME TO te_tmp;
SELECT success, error_code FROM public.process_transaction_atomic(
  '<uuid d une transaction de test>', 'completed', '<uuid agent>');
ROLLBACK;
```

Attendu : `false / SERVER_ERROR`. Mesuré : `false / SERVER_ERROR`, puis
`etat restaure : true`.

### 6.4 Frontend

Redéployer le commit Vercel précédent. Le frontend ne fait qu'afficher : aucun
retour arrière de données.

---

## 7. Défauts trouvés pendant la préparation

| # | Défaut | Impact | État |
|---|---|---|---|
| 1 | L'Edge **déployée** ne transmet jamais `code` (`data.success` lu sur un tableau) | tous les refus sortent en 400 sans code ; l'interface ne peut pas distinguer les causes | **corrigé dans le dépôt**, non déployé — étape 2 |
| 2 | `admin_whitelist` recevait `anon`/`authenticated` dans ma sauvegarde de schéma | la sauvegarde accordait plus de droits que la production (fuite d'adresses e-mail d'administrateurs) | **corrigé** : ACL rétablie à l'identique |
| 3 | Mes bases de répétition (`jaspay_repetition`, `jaspay_r6final`) ne sont **pas** fidèles : 15 tables au lieu de 17, ACL différentes | les résultats de répétition ont été obtenus sur un schéma incomplet | **corrigé** : base `jaspay_fidelite` reconstruite (17/139/56/71/34/7/16/17) et banc rejoué |
| 4 | Contrôle erroné « la fonction ne doit pas contenir `EXCEPTION` » | 018 **ajoute** volontairement un bloc `EXCEPTION` typé ; le contrôle signalait un faux défaut | **corrigé** : contrôle remplacé par `SERVER_ERROR` présent |

### 7.1 Ce que le défaut 3 change (et ne change pas)

Le banc **rejoué sur la base fidèle** redonne exactement les mêmes verdicts :
`t / SAME_STATUS / SAME_STATUS / t / ALREADY_PROCESSED / ALREADY_PROCESSED / t /
INVALID_STATUS`, `transaction_events` BANC-2 et BANC-3 = **0**, concurrence
**1 succès + 1 SAME_STATUS + 1 événement**. Les conclusions tiennent donc.

En revanche, un nombre de notifications dépend du contexte : la règle du trigger
020 est « administrateurs **et** super_admins actifs, **moins l'auteur** ». Sur la
base fidèle (2 admins actifs, l'agent n'en est pas un) : **2 notifications par
événement**. C'est pourquoi le contrôle de §5 affiche les deux valeurs à comparer au
lieu de coder un nombre en dur.

---

## 8. Réconciliation Git

| Branche | Local | Distant | État |
|---|---|---|---|
| `integration/stadium-phase2` | `4a3f008` | `4a3f008` | **synchronisée** |
| `main` | `6fa20ca` | `6fa20ca` | synchronisée |
| `stabilisation/lot1-5-finances-ui-2026-12-05` | `af6545a` | `8c97aad` | local **ahead 1**, behind 0 |
| `feature/stadium-experience-prototype` | `0ef43b5` | `0ef43b5` | synchronisée |
| `fix/router-jsx` | `f69115d` | `f69115d` | synchronisée |

**Aucun commit local non poussé sur la branche de livraison.** Le seul écart est
`af6545a` sur la branche de stabilisation — et il est **déjà intégré** :
`git merge-base --is-ancestor af6545a origin/integration/stadium-phase2` → vrai.
`af6545a` et `0ef43b5` sont tous deux des ancêtres de `4a3f008`.

Chaîne vérifiée, strictement linéaire :

```
main 6fa20ca → … → 8c97aad → af6545a → 0ef43b5 → 83aed98 → d7c34fa → f1379e2
             → 6879b78 → 4d930c4 → 9f5dba9 → 4a3f008
```

Aucun force push pratiqué, aucune réécriture d'historique.

---

## 9. Frontend à livrer — vérifié

| Élément attendu | Présent dans `4a3f008` | Compatibilité |
|---|---|---|
| `useAdminNotifications.js` | ✅ | lit `id, transaction_id, event_type, title, body, reference, amount, currency, transaction_type, created_at, read_at` — **toutes** ces colonnes existent dans 020 ; `lire()` écrit **uniquement** `read_at`, exactement ce que `GRANT UPDATE (read_at)` autorise |
| Traitement `SAME_STATUS` dans `AdminTransactions.jsx` | ✅ | branche `err.code === 'SAME_STATUS'` → bannière `role="status"`, 0 `role="alert"`, relecture de la base |
| `NotificationBell.jsx` | ✅ | consomme le hook |
| `useTransactionNotifications.js` | ✅ | canal utilisateur, indépendant de 020 |

Point de vigilance : **`read_at` est la seule colonne modifiable**. Le hook ne
modifie rien d'autre — vérifié par lecture du code (`.update({ read_at: … })`).

---

## 10. Rollbacks — limites

1. **018** restaure un corps de fonction, pas un état de données. Les événements
   écrits par la version corrigée **restent** : on ne peut pas « dé-transitionner »
   une transaction.
2. **020** détruit la table `admin_notifications` : les notifications existantes sont
   perdues. Acceptable (aucun impact financier), à savoir avant de l'exécuter.
3. **019** retire `transactions` de la publication Realtime : les clients cessent de
   recevoir les mises à jour en temps réel, sans autre effet.
4. **Aucun rollback ne défait un déploiement Vercel** : il faut redéployer le commit
   précédent.
5. La sauvegarde de structure `prod-schema-restaurable.sql` **ne contient pas les
   données** : elle ne sert pas de retour arrière pour les données. Seul le dump
   complet (étape 0.1) le permet.

---

## 11. Ce qui reste bloqué, et pourquoi

| Élément | Blocage |
|---|---|
| Sauvegarde complète (données) | ❌ **pas d'accès réseau à la base depuis l'environnement Arena** (`db.<ref>.supabase.co:5432` → `Network is unreachable`), et aucune variable `SUPABASE_DB_URL` / `DATABASE_URL` fournie |
| Sauvegardes automatiques | ❌ **forfait Free** — non disponibles |
| GO pour toute étape de production | ❌ **attendu du propriétaire** |

Voir `RAPPORT-SAUVERGARDES-MANUELLES.md` pour la procédure exacte.

---

## 12. Critères de réussite (à cocher le jour J)

- [ ] 0.1–0.3 satisfaits, photo « avant » archivée
- [ ] 018 appliquée, `same_status_present = true`, ACL inchangée
- [ ] `rollback-018.sql` disponible et **déjà testé** (c'est fait)
- [ ] Edge version 6+ déployée ; `SAME_STATUS` → **409** ; pannes → **500**
- [ ] 019 appliquée, `transactions_dans_publication = 1`
- [ ] 020 appliquée, `update_table_interdit = true`, `doublons_destinataire = 0`
- [ ] Frontend déployé ; bannière orange, **aucune** bannière rouge sur `SAME_STATUS`
- [ ] `evenements_sans_transition = 0`, `incohérences_historique = 0`
- [ ] Aucun `code` perdu : vérifier qu'un refus métier remonte bien son `code`
