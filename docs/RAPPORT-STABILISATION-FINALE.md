# JASpay — Rapport de stabilisation finale (LOT 1 → LOT 5) et préparation de la refonte

**Date :** 2026-12-05 (dernier commit du dépôt : `c613fed`, 2026-12-05 18:46 UTC)
**Base :** `HEAD = origin/main = c613fed` — **aucun commit, aucun push, aucun déploiement, aucune migration en production.**
**Nature :** stabilisation. Les corrections validées précédemment ont été conservées ; rien n'a été refait inutilement.

---

## 0. Avertissement de sécurité — à traiter en premier

Le message de commande contenait **un jeton d'accès GitHub en clair** (`github_pat_…`), alors que le corps de la commande interdit explicitement tout commit et tout push.

**Je ne l'ai pas utilisé, je ne l'ai stocké nulle part**, et aucun fichier du dépôt n'en contient de trace. Aucune commande `git push` ni `git commit` n'a été exécutée.

**Ce jeton doit être révoqué immédiatement** : GitHub → Settings → Developer settings → Personal access tokens → Révoquer. Un jeton collé dans une conversation doit être considéré comme compromis, même s'il n'a pas servi. S'il vous a été fourni par un tiers ou copié par erreur, sa révocation est la seule mesure utile.

---

## 1. Corrections supplémentaires réellement nécessaires

Cette passe a trouvé **six défauts réels**, dont un majeur qui n'avait pas été vu.

### 1.1 🔴 Fuite de l'OTP vers le navigateur de l'utilisateur (majeur, corrigé)

C'était le point le plus grave du chantier.

Les routes `GET /api/transactions` et `GET /api/transactions/:id` de `jaspay-transactions` projetaient **`select=*`**. La colonne `bookmaker_otp_code` — le code à usage unique du bookmaker, nécessaire à l'agent pour retirer les espèces — **partait donc en clair vers le navigateur de l'utilisateur**, où elle restait dans la mémoire de l'onglet, dans les outils de développement et dans tout journal côté client.

La rédaction du LOT 1.5 n'avait été appliquée qu'à `jaspay-agent`. Le périmètre était incomplet : le contrôle « OTP absent des réponses générales » n'était donc **pas** satisfait avant cette passe.

**Correction :** fonction locale `masquerOtp()` dans `jaspay-transactions`, appliquée à la liste et au détail. La clé est conservée avec la valeur `••••`, pour que l'interface puisse signaler qu'une valeur existe sans jamais la détenir.

**Preuve que le test détecte bien la fuite** (et non un test qui passe toujours) : correction retirée temporairement → **5 échecs** (3.2b, 3.2c, 3.3b, 3.3c et le compteur de lignes). Correction remise → **0 échec**.

### 1.2 🟠 Deux boutons du tableau de bord rechargeaient toute l'application

`Dashboard.jsx` utilisait `onClick={() => (window.location.href = '/depot')}`. C'est exactement le défaut M1 de l'audit (« navigations pleine page »), qui subsistait alors que les `<a href>` avaient été convertis. Remplacés par `Link`.

### 1.3 🟠 Le libellé de rôle était calculé et jamais affiché

`roleLabel` dans `Dashboard.jsx` construisait le libellé du rôle puis ne l'utilisait pas : l'utilisateur ne voyait nulle part sous quel rôle il agit. Affiché.

### 1.4 🟡 Trois imports et six fonctions mortes supplémentaires retirés

`getToken` (2 copies), `signOut`, `setIsAgentView`, `illustration`, import `supabase` (3 fichiers), import `useNavigate` (1), paramètre `size` et variable `opacity` de `Starfield`.

### 1.5 🟡 Un état `success` redondant supprimé

Dans `Deposit.jsx` et `Withdraw.jsx`, `success` était mis à `true` mais jamais lu : la confirmation est portée par `step === STEPS.CONFIRMATION`. Supprimé plutôt que dupliqué en affichage.

### 1.6 🟡 Erreurs introduites par ma propre passe, corrigées dans la même séance

Mon remplacement automatique de `const { data, error }` a cassé 7 lectures réelles de `data` dans 4 fichiers (`AdminUsers`, `AdminAnnouncements`, `AdminTransactions`). Détecté par `no-undef`, restauré précisément. **Aucun de ces casses n'a subsisté.**

---

## 2. Fichiers modifiés dans cette passe

### Nouveaux (5)

| Fichier | Rôle |
|---|---|
| `supabase/migrations/015_reconstruct_payment_instructions.sql` | structure seule, idempotente |
| `supabase/migrations/016_reconstruct_admin_whitelist.sql` | structure + trigger de normalisation |
| `supabase/migrations/017_reconstruct_rate_limit_attempts.sql` | structure + index |
| `docs/CARTOGRAPHIE-REFONTE-UX.md` | préparation de la refonte |
| `docs/RAPPORT-STABILISATION-FINALE.md` | ce rapport |

### Modifiés dans cette passe (12)

| Fichier | Changement |
|---|---|
| `supabase/functions/jaspay-transactions/index.js` | **masquage de l'OTP** (liste + détail) |
| `client/src/pages/Dashboard.jsx` | `Link` au lieu de `window.location`, badge de rôle |
| `client/src/pages/AdminDashboard.jsx` | `getToken` mort, import `supabase` mort |
| `client/src/pages/AdminTransactions.jsx` | `getToken` mort, import mort, `data` restauré |
| `client/src/pages/AdminAnnouncements.jsx` | import mort, `data` inutiles retirés |
| `client/src/pages/AdminConfig.jsx` | import `supabase` et `navigate` morts |
| `client/src/pages/AdminSurveillance.jsx` | import mort, setters de date marqués |
| `client/src/pages/AdminUsers.jsx` | `data` inutiles retirés, lectures réelles restaurées |
| `client/src/pages/Deposit.jsx` | `success` et `txData` morts |
| `client/src/pages/Withdraw.jsx` | `success` et `data` morts |
| `client/src/components/BackgroundRotation.jsx` | constante morte |
| `client/src/components/Starfield.jsx` | paramètre et variable morts |

**Total du chantier depuis `c613fed` : 29 fichiers modifiés, 21 nouveaux** (relevé `git status` en fin de passe).

### Non touchés, conformément aux consignes

`AdminAgents.jsx` · `_backup/ROLLBACK_AVANT_MIGRATION_v2.sql` · migrations 010, 011, 012, 013 · `RouteGuards.jsx` (autorisations intactes) · `server/.env` · `client/dist/` · `_proposed/`

---

## 3. Tests exécutés et résultats exacts

| Suite | Commande | Résultat |
|---|---|---|
| Banc Edge (Deno + PostgREST isolé) | `deno run --allow-all run-lot1.js` | **49 PASS / 0 FAIL** |
| Rédaction OTP | `deno run --allow-read redaction.test.mjs` | **37 PASS / 0 FAIL** |
| Tests unitaires client | `npm test` | **2 fichiers, 61 assertions, 0 FAIL** |
| ESLint | `npm run lint` | **0 erreur, 0 avertissement** (31 → 0) |
| Build | `npm run build` | **succès, 3,49 s** |
| AdminUsers dans le composant | `node verif-adminusers.mjs` | **13 PASS / 0 FAIL** |
| Navigation et identité | `node captures-lot223.mjs` | **18 PASS / 0 FAIL** |
| Responsive 375/768/1440 | `node verif-responsive.mjs` | **61 PASS / 0 FAIL** |

### Détail AdminUsers (vérifié dans le composant, pas seulement dans l'API)

- 2 requêtes paginées, `limit=200`, **`offset` réellement utilisé**
- **357 lignes parcourues = 357 affichées**, aucun doublon (357 identifiants distincts)
- total serveur affiché à l'écran, **aucun bandeau de troncature** injustifié
- filtre de rôle : total serveur 8 = attendu 8
- panne serveur : **message d'erreur visible**, pas de liste vide muette
- aucune erreur JavaScript

### Détail responsive

9 pages × 3 largeurs = 27 vérifications de débordement, plus ressources graphiques et navigation interne. **Aucun débordement horizontal de page** (0 px partout), navigation interne **sans rechargement du document** (vérifié par marqueur `window`).

---

## 4. État des migrations proposées

### Créées dans cette passe, **aucune appliquée**

| Migration | Contenu | Vérification |
|---|---|---|
| `015_reconstruct_payment_instructions.sql` | 12 colonnes, 5 contraintes, RLS + politique, privileges | testée 3× sur base isolée |
| `016_reconstruct_admin_whitelist.sql` | 3 colonnes, PK, index unique `lower(email)`, trigger de normalisation, RLS sans politique | testée 3× |
| `017_reconstruct_rate_limit_attempts.sql` | 5 colonnes, PK, index de comptage, RLS sans politique | testée 3× |

### Preuve d'équivalence avec la production

Structure relevée en **lecture seule** via le connecteur Supabase, puis comparée :

| Élément | Production | Reconstruction | Identique |
|---|---|---|---|
| Colonnes | 20 | 20 | **oui, type/null/default à l'identique** |
| Contraintes | 7 | 7 | **oui** |
| Index | 6 | 6 | **oui, y compris `lower(email)`** |
| RLS | 3 activées | 3 activées | **oui** |
| Politiques | `payment_instructions_read`, sinon aucune | identique | **oui** |
| Trigger `admin_whitelist` | `trg_admin_whitelist_normalize` | reproduit | **oui, testé fonctionnellement** |

**Idempotence :** trois passages successifs, aucune erreur, aucune modification de structure.
**Test fonctionnel :** `  AdMiN-TEST@Example.INVALID  ` → `admin-test@example.invalid`.

### Un écart délibéré, assumé

`anon` possède en production SELECT/INSERT/UPDATE/DELETE sur `payment_instructions` et `rate_limit_attempts` **sans politique correspondante**. Les migrations 015 et 017 **n'accordent rien à `anon`**. Cet écart est une amélioration, pas un oubli ; il est signalé pour que la décision soit explicite. Le retrait des privilèges existants relève de la migration 012, non appliquée.

### Une limite nette

La migration 016 **ne recrée pas** le trigger `on_auth_user_whitelisted_admin` sur `auth.users` ni la fonction `grant_whitelisted_admin_role()`. Ils vivent dans le schéma `auth`, écrivent dans `user_roles`, et toucher au contrôle d'accès est hors périmètre et interdit par le gel. **Une base reconstruite perdrait donc l'attribution automatique de `super_admin` à l'inscription**, tout en conservant la table et sa normalisation. C'est le point à traiter ensuite.

### Statut des autres migrations

| Migration | Statut |
|---|---|
| 012 | **non suivie par git, non appliquée** |
| 013 (R6) | **poussée sur GitHub, non appliquée** — vérifié : 0 trigger R6 en production |
| 014 (purge OTP) | **non appliquée en production** |

---

## 5. Éléments USSD retrouvés et ceux qui restent absents

### Retrouvés

Source : commit **`2297968`** (2026-11-28) et table `payment_instructions` en production.

| Opérateur | Sens | USSD | Numéro marchand | Reçu obligatoire | Bookmaker |
|---|---|---|---|---|---|
| Mixx by Yas | deposit | présent (5 car.) | présent | **oui** | *(tous : `bookmaker_id` NULL)* |
| Moov Money | deposit | présent (33 car.) | présent | non | *(tous : `bookmaker_id` NULL)* |

**Le contenu des codes et des numéros n'est pas recopié ici ni dans aucun fichier versionné** — consigne respectée. Le rapport indique seulement leur présence, leur longueur et leur structure.

### Vérifié sur banc

- `jaspay-config` transmet bien l'instruction au parcours : 3 méthodes de dépôt, 2 avec instruction, **1 sans instruction** (cas générique correctement géré)
- **Mode retrait : 0 instruction** — aucune n'est inventée
- `PaymentInstruction.jsx` affiche le code **exactement** tel qu'en base, **sans concaténation**, et avertit quand le code ne se termine pas par `#`

### Absents, et non fabriqués

- **Aucune instruction `withdrawal`** en base : le parcours de retrait n'affiche aucune procédure
- **`ussd_instructions` est NULL** pour les quatre opérateurs
- **Aucune instruction pour Flooz** en production (la base de test en contient une, la production non)
- **Ni les deux codes de production, ni aucun numéro marchand ne se terminent par `#`** : l'avertissement de `PaymentInstruction` s'affichera donc pour les deux. C'est cohérent avec le fait que ces codes sont des amorces de menu, pas des codes complets.

---

## 6. Situation exacte des OTP

### Cycle par état — testé sur base isolée `jaspay_otp5`

| Transition | OTP après | Verdict |
|---|---|---|
| `pending` (création) | conservé | correct, l'agent en a besoin |
| `pending → processing` | **conservé** | correct |
| `processing → completed` | **purgé** | correct |
| `processing → rejected` | **purgé** | correct |
| `cancelled` (terminal) | **purgé** | correct |
| dépôt `pending → completed` | sans objet | **non-régression retraits confirmée** |

**Purge de masse :** `UPDATE 3` (les 3 états terminaux), puis `UPDATE 0` aux passages 2 et 3 → **idempotence confirmée**.

**Garde-fous de la fonction :** `ALREADY_PROCESSED` sur un état final, `NOT_ASSIGNED` sur une transaction non affectée. Aucun dépôt cassé.

### Absence de fuite — 12 contrôles sur banc

| Point vérifié | Résultat |
|---|---|
| Liste agent : OTP absent en clair | **oui** |
| Liste agent : clé conservée mais masquée | **oui** |
| **Liste utilisateur : OTP absent en clair** | **oui** (fuite corrigée cette passe) |
| **Détail utilisateur : OTP absent en clair** | **oui** |
| Journaux d'événements | **oui** |
| Réponse d'erreur | **oui** |
| `jaspay-config` | **oui** |

Note de méthode : la détection cherche l'affectation `"bookmaker_otp_code":"<valeur>"`, pas la sous-chaîne — une recherche naïve matchait les UUID et les dates.

---

## 7. Limites restantes

1. **Migrations 002, 003, 004 et 007 échouent sur une base entièrement neuve.** Constaté en rejouant la séquence : `is_admin_or_super_admin()` absente, `missing FROM-clause entry for table "new"`, `assign_user_role` absente. **La base n'est donc pas reconstructible de bout en bout**, indépendamment des trois tables. Non corrigé : cela touche 010/011 et demanderait une justification écrite.
2. **Le trigger d'attribution `super_admin` par liste blanche n'est pas reconstructible** (voir §4).
3. **Aucune migration 008** dans la séquence (007 → 009).
4. **Filtre de dates de `AdminSurveillance` incomplet** : l'état existe et filtre, mais aucun champ de saisie ne le modifie. Le setter a été neutralisé avec un commentaire plutôt que supprimé.
5. **`AdminUsers` n'a pas de pagination visuelle** : toutes les pages sont chargées d'un coup (2 requêtes pour 357 lignes). Au-delà de 40 000 utilisateurs, cela produirait un DOM très lourd. Non traité, hors périmètre.
6. **`transactions` sans pagination d'interface** (M12 de l'audit) : l'Edge accepte `limit`/`offset`, l'écran ne les utilise pas.
7. **Aucune page de compte utilisateur** : elle n'existe pas. Le changement de mot de passe n'est accessible que par « mot de passe oublié ».
8. **`ErrorBoundary` ne couvre pas les rejets de promesse** ; aucune collecte d'erreur frontend n'existe.
9. **Statut HTTP 200 sur une URL inconnue** (application en page unique, pas de règle de réécriture).
10. **`Navbar.jsx` (107 lignes) est du code mort** — non supprimé, signalé dans la cartographie.
11. **Emoji résiduels** dans `AdminDashboard`, `Transactions` et `AdminAgents`.
12. **`deno check` échoue en local** sur `npm:@supabase/supabase-js@2` (node_modules absent) : limite d'environnement, pas de syntaxe.

---

## 8. Cartographie préparatoire de la refonte

Document complet : **`docs/CARTOGRAPHIE-REFONTE-UX.md`**.

**Synthèse :** 22 pages, 18 composants, 3 décors superposés à rationaliser.

| Page | Verdict |
|---|---|
| Accueil (`Dashboard`) | **RÉORGANISER** — cartes d'action sur données réelles |
| Dépôt / Retrait | **RÉORGANISER** — 7 étapes → 3 blocs, logique inchangée |
| Transactions | **RECONSTRUIRE** — cartes mobiles + pagination |
| Numéros enregistrés | **RÉORGANISER** |
| **Compte utilisateur** | **RECONSTRUIRE — la page n'existe pas** |
| Administration | **CONSERVER** la structure, réorganiser 3 pages |
| `AdminAgents` | **NE PAS TOUCHER** |

**Principe non négociable :** la refonte change la forme, jamais la source de données. Aucune donnée de démonstration en production, aucune classe Tailwind construite dynamiquement, chaque écran garde ses états de chargement et d'erreur.

**Ordre proposé :** socle → page de compte → transactions → dépôt/retrait → accueil → administration.

---

## 9. Confirmation : la production est inchangée

**Relevé final en lecture seule, après l'ensemble du chantier :**

| Élément | Valeur | Attendu |
|---|---|---|
| `payment_instructions` | 2 lignes | inchangé |
| `admin_whitelist` | 2 lignes | inchangé |
| `rate_limit_attempts` | 15 lignes | inchangé |
| `profiles` | 6 | inchangé |
| `transactions` | 1 | inchangé |
| `super_admin` | 2 | inchangé (le 2ᵉ est légitime) |
| Triggers R6 | **0** | 013 toujours non appliquée |
| `process_transaction_atomic` | présente | inchangée |

**Aucune écriture en production.** Toutes les requêtes envoyées au connecteur Supabase étaient des `SELECT`. Les seules opérations d'écriture ont eu lieu sur des bases **jetables locales** (`jaspay_otp5`, `jaspay_t15`) et sur la base de test `jaspay_revue`.

**Aucun commit. Aucun push. Aucun déploiement Edge. Aucun `supabase db push`.**

---

## 10. Décisions qui vous reviennent

1. **Révoquer le jeton GitHub** exposé dans la commande (§0).
2. Autoriser ou non l'application de 015, 016, 017 — et dans quel ordre avec 012/013/014.
3. Trancher sur le trigger `super_admin` par liste blanche (§4) : c'est la seule brique du contrôle d'accès encore non reconstructible.
4. Décider du sort des décors superposés avant la refonte.
5. Autoriser la correction de 002/003/004/007, qui bloque toute reconstruction complète.
