# Sauvegarde manuelle de la production — état, procédure, et preuve de méthode

Projet : `gdnluwetyoejfqaeoioa` (« JASpay », eu-west-1, PostgreSQL 17.12)
Date : 2026-11-16
**Aucune écriture n'a été effectuée en production.**

---

## 1. Résultat en une ligne

**La sauvegarde complète de la production n'a pas pu être réalisée : l'environnement
Arena n'a aucun accès réseau à la base, et aucune variable `SUPABASE_DB_URL` /
`DATABASE_URL` n'est fournie.** Conformément à la consigne 2, je m'arrête à cette
étape et j'indique exactement ce qui manque (§3). J'ai en revanche **validé la
méthode** de bout en bout sur une base locale (§5), pour que l'exécution réelle ne
réserve aucune surprise.

---

## 2. Inspection de l'environnement (consigne 1) — ce que j'ai trouvé

Aucune valeur n'a été affichée : seuls les **noms** de variables et leur présence.

| Variable | Présence |
|---|---|
| `SUPABASE_DB_URL` | **absente** |
| `DATABASE_URL` | **absente** |
| `POSTGRES_URL` | **absente** |
| `SUPABASE_DB_PASSWORD` | **absente** |
| `PGPASSWORD` / `PGHOST` / `PGUSER` / `PGDATABASE` | **absentes** |
| `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` (env du processus) | **absentes** |

Fichiers `.env` examinés (clés seulement, valeurs masquées) :

| Fichier | Clés présentes | Contient une URL de base ? |
|---|---|---|
| `JASpay/client/.env.local` | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | non (URL REST, pas base) |
| `JASpay/server/.env` | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, … | non |
| `JASpay/.env.example` | ligne `# DATABASE_URL=postgresql://…` | **commentée, sans valeur** |

### 2.1 Pourquoi ce n'est pas seulement une variable manquante

Même avec une URL, la connexion échouerait. Mesuré :

| Test | Résultat |
|---|---|
| DNS `db.gdnluwetyoejfqaeoioa.supabase.co` | résout (`2a05:d018:…`) |
| TCP `:5432` | **injoignable** |
| TCP `:6543` (pooler) | **injoignable** |
| TCP `:443` sur le même hôte | **fermé** |
| `pg_dump` réel | `connection … failed: Network is unreachable` |
| `api.supabase.com:443` | ouvert (d'où le connecteur SQL, qui passe par l'API de gestion, **pas** par la base) |

Le filtre de sortie de l'environnement autorise `api.supabase.com` et
`github.com`, mais **pas** l'hôte de la base. Ce n'est donc pas un oubli de ma part :
le réseau est fermé vers `*.supabase.co` hors API.

### 2.2 Outils disponibles

| Outil | État |
|---|---|
| `pg_dump` / `pg_restore` | ✅ version **17.12**, compatible avec la base 17.12 |
| Supabase CLI (`supabase db dump`) | ❌ absente |
| Connecteur Supabase (SQL) | ✅ mais **pas** un accès fichier : ne peut ni dumper ni exporter des données vers un fichier |

---

## 3. Ce que vous devez fournir pour débloquer (consigne 2)

**Une seule des deux options.**

### Option A — Autoriser l'accès réseau à la base (recommandé)

Si la plateforme le permet, ajouter une règle de sortie autorisant
`db.gdnluwetyoejfqaeoioa.supabase.co:5432` et `:6543`. Il faudra **en plus** fournir
le mot de passe de la base via un secret Arena nommé exactement :

```
SUPABASE_DB_URL
```

au format `postgresql://postgres:<mot-de-passe>@db.gdnluwetyoejfqaeoioa.supabase.co:5432/postgres`

Ce secret est à créer dans le **gestionnaire de secrets Arena**, pas dans ce chat.
Je n'ai pas besoin de le voir : le script ci-dessous le lit dans l'environnement et
ne l'affiche jamais.

### Option B — Faire la sauvegarde hors de l'environnement Arena

Sur une machine disposant du réseau et de la CLI Supabase :

```bash
supabase login
supabase link --project-ref gdnluwetyoejfqaeoioa

mkdir -p ~/jaspay-sauvegardes/$(date +%F) && cd ~/jaspay-sauvegardes/$(date +%F)

# 1. roles PostgreSQL personnalises
supabase db dump --role-only -f roles.sql

# 2. structure du schema
supabase db dump -f schema.sql

# 3. donnees des tables applicatives
supabase db dump --data-only -f data.sql
```

Puis m'envoyer les trois fichiers, ou les conserver et m'indiquer les décomptes de
lignes (§6) — j'ai seulement besoin de comparer.

> ⚠️ **Le mot de passe de la base ne doit pas transiter par ce chat.** Si l'option A
> est retenue, il doit être posé comme secret Arena. C'est la seule façon de
> respecter votre consigne 1.

---

## 4. Pourquoi les sauvegardes du Dashboard ne suffisent pas

Vous l'avez indiqué : le forfait **Free** ne fournit pas de sauvegardes
automatiques. C'est confirmé et cela rend l'étape 0 du dossier de mise en production
**bloquante** : sans dump manuel, il n'existe aucun point de retour.

---

## 5. Preuve de méthode — exécutée intégralement en local

Faute d'accès à la production, j'ai validé toute la chaîne sur une base PostgreSQL
17.12 locale dont le schéma est une copie **vérifiée** de la production
(`prod-schema-restaurable.sql`, identité prouvée par 6 empreintes MD5).

### 5.1 Jeu de démonstration (fictif, local, jamais en production)

2 comptes, 2 bookmakers, 2 transactions (`DEMO-1` dépôt, `DEMO-2` retrait),
2 événements, 1 rôle.

### 5.2 Export

| Fichier | Taille | SHA-256 |
|---|---|---|
| `roles.sql` | 201 o | `fef82d45272413f162a7bae4a2c2115039bcaf5cb82608bae0f025fbae15da87` |
| `schema.sql` | 59 426 o | `f3fc7cfbdb035fa1057b2de9a6abdfc8dd685a7f29e8fd1949948308a1a54560` |
| `donnees.sql` | 6 542 o | `e35035002318c56a0a5b9b6a7490ed479f15b34c2be80910f50f71eed1023e89` |

Contenu du dump de données, mesuré ligne par ligne :

```
public.admin_actions       = 1
public.bookmakers          = 2
public.profiles            = 2
public.transactions        = 2
public.transaction_events  = 2
public.user_roles          = 1
```

### 5.3 Restauration — et un piège qu'il faut connaître

**Première tentative : échec silencieux.** Les transactions et les rôles manquaient à
l'arrivée (`2|2|2|1|…` → `0|0|2|0|…`).

Cause réelle : les triggers `on_auth_user_created` et
`on_auth_user_whitelisted_admin` sont recréés par le dump de schéma. Au `COPY` dans
`auth.users`, ils réinsèrent des `profiles` / `user_roles` déjà présents, ce qui
viole une clé primaire et **interrompt la suite du fichier de données**.

**Correction** : restaurer les données avec les triggers neutralisés.

```bash
psql -d "$CIBLE" -v ON_ERROR_STOP=1 -f schema.sql
psql -d "$CIBLE" -v ON_ERROR_STOP=1 -c "SET session_replication_role = replica;"
psql -d "$CIBLE" -v ON_ERROR_STOP=1 -f donnees.sql   # ou \i donnees.sql sous SET
```

`session_replication_role = replica` exige un rôle superutilisateur ou
`SET` sur ce paramètre. **C'est une limite réelle à vérifier** : si le rôle de
restauration ne l'a pas, il faut soit l'accorder temporairement, soit restaurer dans
`auth` séparément.

### 5.4 Vérification finale — réussie

| Table | Source | Restaurée | Empreinte MD5 |
|---|---|---|---|
| `transactions` | 2 | 2 | `8a3bbd05…` **✓** |
| `transaction_events` | 2 | 2 | `a6a5d29b…` **✓** |
| `profiles` | 2 | 2 | `36e78c29…` **✓** |
| `user_roles` | 1 | 1 | `7085b4cb…` **✓** |

Décomptes identiques **et** empreintes de contenu identiques : une valeur altérée
serait détectée, un simple comptage ne suffirait pas.

---

## 6. Contrôles à exécuter sur la vraie sauvegarde (consigne 6)

Avant de déclarer la sauvegarde exploitable, comparer **production en lecture seule**
et **base restaurée** :

```sql
SELECT 'transactions', count(*) FROM public.transactions
UNION ALL SELECT 'transaction_events', count(*) FROM public.transaction_events
UNION ALL SELECT 'profiles', count(*) FROM public.profiles
UNION ALL SELECT 'user_roles', count(*) FROM public.user_roles
UNION ALL SELECT 'admin_sessions', count(*) FROM public.admin_sessions
UNION ALL SELECT 'audit_logs', count(*) FROM public.audit_logs
UNION ALL SELECT 'bookmakers', count(*) FROM public.bookmakers
UNION ALL SELECT 'payment_providers', count(*) FROM public.payment_providers
UNION ALL SELECT 'payment_methods', count(*) FROM public.payment_methods
UNION ALL SELECT 'payment_instructions', count(*) FROM public.payment_instructions
UNION ALL SELECT 'announcements', count(*) FROM public.announcements
UNION ALL SELECT 'platform_settings', count(*) FROM public.platform_settings;
```

Puis les empreintes de contenu :

```sql
SELECT md5(string_agg(t::text,'|' ORDER BY t::text)) FROM public.transactions t;
SELECT md5(string_agg(e::text,'|' ORDER BY e::text)) FROM public.transaction_events e;
```

**Valeurs de référence en production, relevées le 2026-11-16 :**

| Table | Lignes |
|---|---|
| `transactions` | **3** |
| `transaction_events` | **13** |
| `profiles` | **6** |
| `user_roles` | **2** |
| `admin_sessions` | **27** |
| `audit_logs` | 1 |
| `bookmakers` | 3 |
| `announcements` | 7 |
| `platform_settings` | 0 |

Ces nombres doivent se retrouver **à l'identique** dans la restauration.

---

## 7. Limites à documenter (consigne 8)

1. **Le dump standard exclut `auth` et `storage`** (schémas gérés par Supabase).
   `supabase db dump` les ignore par conception. **Ce n'est donc pas une sauvegarde
   intégrale du projet Supabase.** Les utilisateurs (`auth.users`) et les fichiers de
   Storage n'y sont pas.
2. **Aucune Edge Function dans le dump** : leur code vit dans le dépôt Git.
3. **Aucun secret** (variables d'environnement des fonctions, clés d'API).
4. **Le Storage n'est pas sauvegardé** — les preuves de paiement
   (`payment-proofs`) sont des objets binaires, hors dump SQL.
   Aujourd'hui `payment_proof_path` est `NULL` sur les 3 transactions, mais cela
   changera.
5. **La restauration doit neutraliser les triggers** (§5.3), sinon elle perd
   silencieusement des lignes.
6. **`session_replication_role`** peut nécessiter des droits superutilisateur.
7. **Le dump ne restaure pas les rôles créés par Supabase** (`anon`,
   `authenticated`, `service_role`) : ils existent déjà dans un projet Supabase cible.
8. **Un dump n'est pas une sauvegarde tant qu'il n'a pas été restauré.** C'est
   pourquoi §5 valide la restauration, pas seulement l'export.

---

## 8. Consignes respectées

| Consigne | État |
|---|---|
| 1. Inspecter sans afficher de secret | ✅ noms et présences seulement |
| 2. Si connexion absente : s'arrêter et indiquer la variable | ✅ `SUPABASE_DB_URL` (§3) |
| 3. Exports CLI (rôles / schéma / données) | ⏸️ impossible — procédure exacte fournie (§3) |
| 4. Fichiers hors dépôt Git | ✅ démonstration dans `/home/user/sauvegardes-locales/`, **hors** `JASpay/` |
| 5. Vérifier non-vide et contenu | ✅ fait sur la démonstration (§5.2) |
| 6. Compter les tables critiques | ⏸️ production inaccessible ; références relevées (§6) |
| 7. SHA-256 + rapport | ✅ §5.2 et ce document |
| 8. Ne rien modifier en production | ✅ aucune écriture ; seules lectures SQL |

---

## 9. Verdict

| Question | Réponse |
|---|---|
| Sauvegarde complète de production réalisée ? | **NON** — accès base absent |
| Variable à ajouter ? | **`SUPABASE_DB_URL`**, en secret Arena |
| Méthode validée de bout en bout ? | **OUI** — export, restauration, vérification par empreinte |
| Piège identifié ? | **OUI** — triggers bloquant la restauration des données |
| La production a-t-elle été touchée ? | **NON** |
| Migration autorisée à ce stade ? | **NON** — étape 0 du dossier toujours bloquante |
