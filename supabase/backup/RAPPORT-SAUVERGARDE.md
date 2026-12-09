# Sauvegarde de la production — état réel, procédure, et ce qui reste à faire

Projet Supabase : `gdnluwetyoejfqaeoioa` (« JASpay », eu-west-1, PostgreSQL 17.12).
Document rédigé le 2026-11-16. **Aucune écriture n'a été faite en production.**

---

## 1. Ce qui a été fait, et ce que ça vaut

### 1.1 Sauvegarde de structure : faite et **vérifiée par restauration**

Fichier : `prod-schema-restaurable.sql`

Contenu, relevé sur la production **en lecture seule** via les vues système :

| Objet | Production | Restauré dans `jaspay_restauration` |
|---|---|---|
| Tables (`public`) | 17 | 17 |
| Colonnes | 139 | 139 |
| Contraintes | 56 | 56 |
| Index | 71 | 71 |
| Politiques RLS | 34 | 34 |
| Tables avec RLS actif | 17 / 17 | 17 / 17 |
| Triggers | 7 | 7 |
| Fonctions et procédures | 16 | 16 |

L'égalité n'est pas une coïncidence de comptage : les **empreintes MD5** des jeux
normalisés sont identiques entre la production et la base restaurée.

| Jeu comparé | Empreinte production | Empreinte restaurée |
|---|---|---|
| Colonnes (nom, type, nullabilité, défaut) | `18d512e2…` | `18d512e2…` |
| Contraintes (nom + définition) | `1fecbf28…` | `1fecbf28…` |
| Index (définition complète) | `c6916295…` | `c6916295…` |
| Politiques (table, cmd, USING, WITH CHECK) | `820081a6…` | `820081a6…` |
| Triggers (définition complète) | `84d4bcdc…` | `84d4bcdc…` |
| **Définitions de routines (16/16, normalisées)** | voir §1.3 | **identiques** |

### 1.2 Restauration testée, et testée **fonctionnellement**

La restauration n'a pas seulement été comptée, elle a été **exécutée** :

- `INSERT` dans `auth.users` → le trigger `on_auth_user_created` crée bien le profil ;
- `INSERT` dans `admin_whitelist` puis dans `auth.users` → promotion automatique en
  `super_admin` **et** ligne dans `admin_actions` ;
- suppression du dernier `super_admin` → **refusée** par le trigger différé ;
- appel de `process_transaction_atomic` → transition réelle, événement écrit.

### 1.3 Un écart trouvé puis corrigé pendant la vérification

Les 16 définitions de routines ont d'abord été écrites à la main. Le contrôle par
empreinte a montré une différence sur `create_first_super_admin()` : les valeurs
par défaut `IN` de PostgreSQL manquaient sur les autres (`pg_get_function_identity_arguments`
tronque les mots-clés), ce qui faisait diverger le texte de la définition. Corrigé
en reproduisant le corps au caractère près ; après correction, **16/16 identiques**.

Autre écart corrigé : les clés primaires avaient d'abord été écrites comme index
uniques. Une clé primaire n'est pas un index unique (elle impose `NOT NULL` et peut
être ciblée par une clé étrangère). La restauration comptait 29 contraintes au lieu
de 56 ; après correction, 56 — et les empreintes concordent.

### 1.4 Ce que cette sauvegarde **ne contient pas**

- **Aucune donnée.** Volontairement. Les tables de production contiennent des
  courriels, des numéros de téléphone, des références de paiement et, dans
  `admin_sessions`, des **jetons de session**. Les recopier hors du projet créait un
  risque réel sans bénéfice pour la vérification demandée. Le volume est faible
  (3 transactions, 13 événements, 6 profils), mais « faible » ne veut pas dire
  « inoffensif » : un jeton de session copié reste un jeton de session.
- **Aucun secret** : ni clé d'API, ni mot de passe de base, ni variable d'environnement.
- **Pas le contenu de `auth.users`** (géré par Supabase Auth).

**Conséquence à assumer clairement : ceci est une sauvegarde de STRUCTURE, pas une
sauvegarde complète.** Elle permet de reconstruire intégralement la base *vide* et
correcte. Elle ne permet pas de restaurer les données existantes.

---

## 2. Pourquoi le dump complet n'a pas été fait depuis ici

Un dump complet exige `pg_dump` avec les identifiants de la base, ou l'accès au
tableau de bord. **Aucun des deux n'est disponible dans cet environnement** :

- la connexion directe à `db.gdnluwetyoejfqaeoioa.supabase.co` n'est pas ouverte ;
- le mot de passe de la base n'est pas — et ne doit pas être — dans le workspace ;
- le connecteur Supabase donne un accès SQL, pas un accès fichier ni `pg_dump`.

Il n'y a donc **pas eu de dump binaire**, et il n'est pas prétendu qu'il y en a eu un.

---

## 3. Procédure à exécuter par vous, pour une sauvegarde complète

### Option A — Tableau de bord Supabase (aucune ligne de commande)

1. Ouvrir <https://supabase.com/dashboard/project/gdnluwetyoejfqaeoioa>.
2. Menu de gauche → **Database** → **Backups**.
3. Vérifier la ligne du **plan** : sur l'offre gratuite, seuls les *Daily backups*
   sont proposés avec une rétention courte (7 jours). Sur les offres payantes,
   *Point in Time Recovery* permet de revenir à la minute.
4. Cliquer sur **Download** sur la sauvegarde la plus récente, **et** la veille.
   Deux fichiers valent mieux qu'un : si le dernier dump contient déjà une anomalie,
   le précédent est le seul recours.
5. Conserver les fichiers **hors du dépôt git** (jamais dans `JASpay/`).

> Ce que fait réellement ce bouton : il télécharge une archive du dump physique
> pris par Supabase. C'est un **vrai dump complet**, données comprises. C'est la voie
> la plus fiable et elle ne demande aucun secret supplémentaire.

### Option B — `pg_dump` en ligne de commande (si vous préférez le contrôler)

Récupérer d'abord le mot de passe : **Project Settings → Database → Database password**
(régénérable si perdu). Puis, sans jamais l'écrire dans un fichier du dépôt :

```bash
# Le mot de passe est saisi interactivement, il ne figure dans aucun historique.
pg_dump "postgresql://postgres@db.gdnluwetyoejfqaeoioa.supabase.co:5432/postgres" \
        -Fc --no-owner --no-privileges \
        -f "$HOME/sauvegardes/jaspay-$(date +%F).dump"
```

`-Fc` produit une archive compressée restaurable par `pg_restore`. `--no-owner`
évite les erreurs de propriétaire à la restauration dans un projet différent.

### Option C — Le seul cas où un dump est inutile

S'il ne s'agit que de préparer l'application des migrations 018/019/020, la
sauvegarde de structure de ce dossier est **suffisante** : les trois migrations ne
touchent aucune donnée existante (018 remplace un corps de fonction, 019 ajoute une
table à une publication, 020 crée une table et un trigger). Aucune ligne de
`transactions` n'est modifiée par ces migrations.

---

## 4. Vérifier qu'une sauvegarde est utilisable — la seule preuve qui compte

Une sauvegarde non restaurée n'est pas une sauvegarde. La méthode appliquée ici,
reproductible :

```bash
createdb jaspay_verif
psql -v ON_ERROR_STOP=1 -d jaspay_verif -f prod-schema-restaurable.sql
# puis comparer les cinq empreintes (voir §1.1) entre les deux bases
```

Pour un dump complet, remplacer la première commande par :

```bash
pg_restore -d jaspay_verif --no-owner --no-privileges jaspay-AAAA-MM-JJ.dump
```

et comparer les **décomptes de lignes** table par table, plus quelques empreintes
de contenu (`md5(string_agg(...))`) sur les tables sensibles.

---

## 5. Limites à garder en tête

1. **Rétention.** Sur l'offre gratuite, un incident détecté au-delà de la fenêtre de
   rétention n'est plus couvert. À vérifier dans *Database → Backups*.
2. **Ce dump ne contient pas les Edge Functions.** Leur code vit dans le dépôt
   (`supabase/functions/`), pas dans la base. Une restauration ne les redéploie pas.
3. **Ce dump ne contient pas les secrets** (variables d'environnement des fonctions,
   clés d'API). À sauvegarder séparément, dans un gestionnaire de mots de passe.
4. **Le Storage n'est pas dans le dump.** Les preuves de paiement
   (`payment-proofs`) sont des objets de Storage ; aucune transaction actuelle n'en a
   (`payment_proof_path` est `NULL` sur les 3 lignes), mais cela changera.
5. **`auth.users` n'est pas restauré par un `pg_dump` du schéma `public`.** Un dump
   complet inclut le schéma `auth` ; une restauration partielle non.

---

## 6. Verdict

| Question | Réponse |
|---|---|
| Sauvegarde de structure faite ? | **Oui** |
| Restauration vérifiée ? | **Oui**, dans `jaspay_restauration`, avec exécution fonctionnelle |
| Identité avec la production prouvée ? | **Oui**, 6 empreintes sur 6 |
| Sauvegarde complète (données) faite ? | **Non** — accès base indisponible depuis ici |
| Procédure de sauvegarde complète fournie ? | **Oui**, §3 option A (tableau de bord) |
| Une restauration de production a-t-elle été tentée ? | **Non**, et elle ne doit pas l'être |
