# JASpay — Cartographie préparatoire de la refonte UX/UI

**Date :** 2026-12-05
**Portée :** préparation seulement. **Aucune reconstruction n'est engagée.**
**Base :** `HEAD = origin/main = c613fed` + corrections locales non commitées.

---

## 1. Principe directeur

La refonte doit changer la **forme**, jamais la **source de données**. Aucun écran ne doit afficher une valeur qui ne vienne pas d'un appel réel déjà existant (`jaspay-config`, `jaspay-transactions`, `jaspay-agent`, `jaspay-admin-*`). Aucun jeu de démonstration en production.

Trois règles qui découlent des défauts déjà corrigés :

1. **Un état de chargement et un état d'erreur sont obligatoires sur chaque écran qui lit des données.** Le défaut LOT 5.2 (liste vide confondue avec une panne) ne doit pas revenir sous une nouvelle apparence.
2. **Aucune classe Tailwind construite dynamiquement.** Les tables de classes sont écrites en toutes lettres (`utils/transactionStatus.js`).
3. **Aucune navigation interne par `window.location` ou `<a href>`.** Le routeur gère tout, sinon l'état est perdu.

---

## 2. Inventaire réel (relevé, pas supposé)

**22 pages**, **18 composants**. Routes déclarées : 22.

Décors actifs : `Starfield` (fond étoilé, racine), `MenuMarquee` (bandeau sous la barre), `BackgroundRotation`, `LeagueStrip`, `FloatingElements`.
**Code mort confirmé : `Navbar.jsx` (107 lignes) n'est importé par aucun fichier.**

---

## 3. Cartographie page par page

Légende : **CONSERVER** = fonctionne et doit rester tel quel · **RÉORGANISER** = contenu bon, mise en page à refaire · **RECONSTRUIRE** = structure à reprendre entièrement.

### 3.1 Accueil utilisateur — `Dashboard.jsx` (289 lignes)

| Élément | Verdict | Remarque |
|---|---|---|
| `PageShell`, barre, wordmark | **CONSERVER** | wordmark et mark corrigés au LOT 3 |
| Cartes de statistiques (`StatCard`) | **RÉORGANISER** | aujourd'hui de simples compteurs ; le modèle cible veut des cartes avec accès direct à l'action |
| Boutons dépôt / retrait | **RÉORGANISER** | passés en `Link` (plus de rechargement) ; à intégrer dans des cartes d'action |
| Badge de rôle | **CONSERVER** | ajouté à cette passe, informatif |
| `BackgroundRotation`, `PageDecor`, `FloatingElements` | **RÉORGANISER** | trois décors superposés ; le modèle cible est plus sobre (bleu nuit + surfaces anthracite) |
| Historique récent | **CONSERVER** | données réelles |

### 3.2 Dépôt — `Deposit.jsx` (583 lignes)

| Élément | Verdict | Remarque |
|---|---|---|
| Parcours en 7 étapes | **RÉORGANISER** | 7 étapes est trop pour le modèle cible ; regrouper en 3 blocs (montant, opérateur, confirmation) **sans changer la logique** |
| Sélection bookmaker + `BrandLogo` | **CONSERVER** | logos actifs, fallback en place |
| `PaymentInstruction` (USSD) | **CONSERVER** | affiche le code exact de la base, aucun code inventé |
| `ProofUpload` (preuve de dépôt) | **CONSERVER** | règle `requires_receipt` serveur |
| Erreur de configuration + `reload` | **CONSERVER** | ajouté cette passe |
| Indicateur d'étapes | **RECONSTRUIRE** | visuel à refaire, la logique d'étape reste |

### 3.3 Retrait — `Withdraw.jsx` (589 lignes)

| Élément | Verdict | Remarque |
|---|---|---|
| Parcours multi-étapes | **RÉORGANISER** | même traitement que le dépôt |
| Champs ville / point de retrait / OTP | **CONSERVER** | l'OTP est masqué en lecture, jamais réaffiché |
| Erreur de configuration + `reload` | **CONSERVER** | ajouté cette passe |
| Aucune instruction de retrait | **À SIGNALER À L'ÉCRAN** | `payment_instructions` ne contient que `deposit`. Un bloc « procédure de retrait » ne doit **pas** être inventé ; prévoir un texte d'attente explicite |

### 3.4 Transactions — `Transactions.jsx` (179 lignes)

| Élément | Verdict | Remarque |
|---|---|---|
| Tableau | **RECONSTRUIRE** | sur mobile, tableau à faire défiler ; le modèle cible veut des cartes empilées |
| Badges de statut | **CONSERVER** | classes statiques corrigées |
| Filtre par statut | **CONSERVER** | |
| Pagination | **RECONSTRUIRE** | absente (M12 de l'audit) ; à ajouter avec `limit`/`offset` réels |
| État vide | **RÉORGANISER** | l'emoji 📋 doit devenir une icône SVG comme pour l'admin |

### 3.5 Numéros enregistrés — `SavedNumbers.jsx` (369 lignes)

| Élément | Verdict | Remarque |
|---|---|---|
| Liste et formulaire | **RÉORGANISER** | fonctionnel, mise en page datée |
| Validation de numéro | **CONSERVER** | |

### 3.6 Compte utilisateur — **PAGE INEXISTANTE**

Il n'existe **aucune** page de compte. Les informations (email, rôle, mot de passe) sont dispersées : email dans la barre, rôle dans `Dashboard`, changement de mot de passe uniquement via le parcours « mot de passe oublié ».

** → RECONSTRUIRE : créer `Account.jsx`.** Contenu minimal, branché sur `useAuth` et non sur des données simulées : email (lecture), rôle (lecture), changement de mot de passe réel via Supabase Auth, déconnexion, liens CGU et Confidentialité (actuellement dans le pied de `Dashboard`).

### 3.7 Administration — `AdminLayout.jsx` + 7 pages

| Élément | Verdict | Remarque |
|---|---|---|
| `AdminLayout` (barre + latérale + menu mobile) | **CONSERVER** | corrigé cette passe : menu mobile, `NavLink`, icônes SVG |
| `AdminDashboard` | **RÉORGANISER** | `StatCard` avec `icone` statique ; à aligner sur le modèle cible |
| `AdminUsers` | **CONSERVER** | pagination 357 lignes vérifiée dans le composant |
| `AdminAgents` | **NE PAS TOUCHER** | onglet considéré terminé |
| `AdminTransactions` | **RÉORGANISER** | tableau à cartes sur mobile |
| `AdminConfig` | **RÉORGANISER** | formulaire long, à découper en sections |
| `AdminAnnouncements` | **RÉORGANISER** | |
| `AdminSurveillance` | **CONSERVER** | onglets réels corrigés ; filtre de dates **incomplet** (état sans champ de saisie, voir limites) |

### 3.8 Pages d'authentification — Login, Register, ForgotPassword, ResetPassword, AuthCallback

| Élément | Verdict |
|---|---|
| Formulaires et validation | **CONSERVER** |
| `PasswordChecklist`, `PasswordToggle`, `GoogleButton` | **CONSERVER** |
| Mise en page, décors | **RÉORGANISER** |

### 3.9 Pages légales et 404 — CGU, Confidentialite, NotFound

**CONSERVER.** Contenu correct, liens internes passés en `Link`, 404 ajoutée.

---

## 4. Composants transverses

| Composant | Verdict | Motif |
|---|---|---|
| `PageShell` | **CONSERVER** | wordmark, mark, bandeau |
| `BrandLogo` | **CONSERVER** | logos + fallback, pas de logo inventé |
| `BackButton` | **CONSERVER** | libellé toujours visible, débordement corrigé |
| `ErrorBoundary` | **CONSERVER** | ajouté cette passe |
| `PaymentInstruction`, `ProofUpload` | **CONSERVER** | règles financières serveur |
| `AdminIcons` (7 SVG) | **CONSERVER** | à étendre : il reste des emoji dans `AdminDashboard` (✅❌👥📤📥🔄🚫), `Transactions` (📋) et `AdminAgents` (🔒). Ces trois fichiers sont hors du périmètre traité ici ou protégés (`AdminAgents`) |
| `Starfield`, `BackgroundRotation`, `FloatingElements`, `LeagueStrip`, `MenuMarquee` | **RÉORGANISER** | cinq décors ; le modèle cible demande un fond bleu nuit sobre. **Décision à prendre**, pas à imposer |
| **`Navbar.jsx`** | **SUPPRIMER** | 107 lignes, jamais importé |

---

## 5. Modèle visuel cible — correspondance

| Exigence du modèle | État actuel | Écart |
|---|---|---|
| Fond bleu nuit | `bg-space-900` + `Starfield` + `BackgroundRotation` | trop de décors superposés |
| Surfaces anthracite | `.card` | existe, cohérent |
| Accents cyan | `electric-400/500` | conforme |
| Identité JASpay | wordmark + mark | fait (LOT 3) |
| Statistiques claires | `StatCard` | chiffres seuls, sans contexte ni action |
| Cartes d'action structurées | boutons isolés | à créer |
| Opérateurs visibles | `BrandLogo` | fait, logos actifs |
| Mobile réellement adapté | navigation admin OK | tableaux non adaptés (transactions) |

---

## 6. Ordre de réalisation proposé

1. **Socle** : supprimer `Navbar.jsx`, trancher sur les décors, créer les primitives de carte. Aucune page touchée.
2. **Page de compte** : seule page manquante, la plus utile.
3. **Transactions** : cartes mobiles + pagination réelle.
4. **Dépôt / Retrait** : regroupement des étapes, à logique inchangée.
5. **Accueil** : cartes d'action sur les données existantes.
6. **Administration** : `AdminDashboard`, `AdminConfig`, `AdminAnnouncements`, `AdminTransactions`.

Chaque étape se termine par : build, lint, tests, et vérification à 375 / 768 / 1440 px.

---

## 7. Ce qui ne doit pas changer pendant la refonte

- `AdminAgents.jsx` (terminé).
- Les règles serveur : `requires_receipt`, preuve de dépôt, vérification `supports_*`, masquage de l'OTP.
- Les noms de champs renvoyés par les Edge Functions (`count`, `users`, `methods`, `instruction`).
- Les migrations déjà écrites.
- Aucune instruction USSD, aucun numéro marchand, aucun logo fabriqué.

---

*Aucune reconstruction n'a été commencée. Ce document est une préparation soumise à validation.*
