# JASpay — Livrable de finalisation (LOT 2 → LOT 5)

**Date de rédaction :** 2026-12-05 (dernier commit du dépôt : `c613fed`, 2026-12-05 18:46 UTC)
**Base :** `HEAD = origin/main = c613fed` — **aucun commit, aucun push, aucun déploiement.**
**Portée :** LOT 2.2 à 2.4, LOT 3, LOT 4 (relevé), LOT 5. Le LOT 1 et le LOT 1.5 étaient déjà livrés.

---

## 1. Fichiers modifiés

### Modifiés (27 suivis par git)

| Fichier | Ce qui a changé |
|---|---|
| `client/index.html` | manifeste, apple-touch-icon dimensionné, theme-color unique, description unique |
| `client/package.json` / `package-lock.json` | scripts `test` et `lint`, ESLint en devDependency |
| `client/src/App.jsx` | `ErrorBoundary` racine, route joker → `NotFound` |
| `client/src/components/BackButton.jsx` | libellé toujours visible, `overflow-hidden` rétabli |
| `client/src/components/BrandLogo.jsx` | logos officiels activés, table extraite vers `utils/brands.js` |
| `client/src/components/PageShell.jsx` | wordmark à partir de 640 px, mark en dessous |
| `client/src/components/PaymentInstruction.jsx` | (LOT 1.5, déjà livré) |
| `client/src/components/ProofUpload.jsx` | (LOT 1.3, déjà livré) |
| `client/src/pages/AdminAnnouncements.jsx` | échappements inutiles retirés, `getToken` mort supprimé |
| `client/src/pages/AdminConfig.jsx` | `getToken` mort supprimé |
| `client/src/pages/AdminDashboard.jsx` | retour vers `/`, classes d'icône statiques |
| `client/src/pages/AdminLayout.jsx` | menu mobile, `NavLink`, icônes SVG |
| `client/src/pages/AdminSurveillance.jsx` | onglets réels, un seul panneau, `getToken` mort supprimé |
| `client/src/pages/AdminTransactions.jsx` | jeton mort retiré |
| `client/src/pages/AdminUsers.jsx` | `getToken` cassé supprimé |
| `client/src/pages/CGU.jsx` | `<a href>` → `Link` |
| `client/src/pages/Confidentialite.jsx` | `<a href>` → `Link` |
| `client/src/pages/Dashboard.jsx` | `<a href>` → `Link` (3 occurrences) |
| `client/src/pages/Deposit.jsx` | erreur de configuration affichée, état de chargement, `reload` |
| `client/src/pages/TransactionDetail.jsx` | tables de statut importées, bordure statique |
| `client/src/pages/Transactions.jsx` | `<a href>` → `Link`, tables importées, bordure statique |
| `client/src/pages/Withdraw.jsx` | erreur de configuration affichée, état de chargement |
| `supabase/functions/jaspay-admin-users/index.js` | comptage `head:true` quand `count` est nul |
| `supabase/functions/jaspay-agent/index.js` | masquage OTP (LOT 1.5) |
| `supabase/functions/jaspay-config/index.js` | (LOT 1, déjà livré) |
| `supabase/functions/jaspay-transactions/index.js` | (LOT 1, déjà livré) |

### Créés (16 non suivis, rapport inclus)

| Fichier | Rôle |
|---|---|
| `client/eslint.config.mjs` | configuration ESLint 9 (flat config) |
| `client/public/manifest.webmanifest` | manifeste PWA |
| `client/public/icon-192.png`, `icon-512.png` | icônes dérivées de l'apple-touch-icon existant |
| `client/src/components/ErrorBoundary.jsx` | filet de sécurité de rendu |
| `client/src/components/icons/AdminIcons.jsx` | 7 icônes SVG, aucune dépendance |
| `client/src/hooks/usePaymentConfig.js` | chargeur unique dépôt/retrait (déjà présent) |
| `client/src/pages/NotFound.jsx` | vraie page 404 |
| `client/src/utils/brands.js` | reconnaissance des marques, testable sans React |
| `client/src/utils/transactionStatus.js` | libellés et classes de statut, une seule source |
| `client/src/utils/brandAndStatus.test.mjs` | 39 assertions |
| `docs/ETAT-MIGRATIONS-LOT4.md` | relevé LOT 4 |
| `supabase/functions/_shared/redaction.js` + `.test.mjs` | rédaction récursive (LOT 1.5) |
| `supabase/migrations/014_purge_otp_terminal.sql` | purge OTP, **non appliquée** |
| `docs/ETAT-MIGRATIONS-LOT4.md`, `docs/LIVRABLE-FINAL-LOT2-5.md` | rapports de ce chantier |

**Non touchés, conformément aux consignes :** `AdminAgents.jsx`, `_backup/ROLLBACK_AVANT_MIGRATION_v2.sql`, migrations 010, 011, 012, 013, `server/.env`, `client/dist/`.

---

## 2. Corrections implémentées

### LOT 2 — Administration et navigation

**2.2 Onglets de Surveillance.** Les deux boutons avaient `onClick={() => { }}` et les deux panneaux étaient rendus l'un sous l'autre. La gestion des sessions était donc présente mais inatteignable en tant qu'onglet. Ajout d'un état `activeTab`, `role="tablist"` / `role="tab"` / `role="tabpanel"`, `aria-selected`, `aria-controls`. **Un seul panneau est monté à la fois.**

**2.3 Retour depuis `/admin`.** `BackButton to="/admin"` sur la page `/admin` renvoyait vers elle-même : le clic n'avait aucun effet visible. Destination changée en `/`, libellé « Retour à l'accueil ». Le libellé était replié en `max-w-0 opacity-0` (visible seulement au survol ou au focus) : il est désormais toujours affiché.

**2.4 Navigation mobile.** La barre latérale est `hidden md:flex` et **aucun équivalent n'existait** sous 768 px : l'administration n'avait aucune navigation sur téléphone. Ajout d'un bouton `aria-expanded` / `aria-controls`, d'un panneau reprenant **la même liste `sidebarItems`** (aucune route dupliquée), fermeture au changement de page et par Échap, `NavLink` à la place des `<a href>`.

### LOT 3 — Identité visuelle

**3.1 Wordmark.** `jaspay-wordmark.png` (1290×200, transparence) était dans le dépôt mais importé par **aucun** composant. La barre utilisait `jaspay-logo-icon.png`, 64×35 **sans canal alpha** — un rectangle opaque. Le wordmark est utilisé à partir de 640 px, `jaspay-mark.png` en dessous (le wordmark réduit à 375 px serait illisible).

**3.2 Logos.** `USE_OFFICIAL_LOGOS` passé à `true`. Les cinq visuels fournis sont servis (4 fichiers + 1win inliné en base64 car < 4 ko, vérifié dans `dist/assets`). **Aucun logo fabriqué.** Flooz n'a aucune image fournie : la marque reste reconnue pour l'affichage du nom, le badge neutre prend le relais.

**3.3 Icônes.** Les sept emoji de la navigation (📊 👥 💱 🛡️ ⚙️ 📢 🔍) sont remplacés par sept SVG au trait, `currentColor`, `aria-hidden`, sans dépendance.

**3.4 Manifeste.** `manifest.webmanifest` créé et référencé, `icon-192` et `icon-512` générés depuis l'icône existante. Les cinq ressources répondent 200 (mesuré).

### LOT 5 — Fiabilité frontend

**5.1 Navigations pleine page.** Sept `<a href="/…">` internes provoquaient un rechargement complet de l'application : `Dashboard` (3), `Transactions` (3), `CGU` (1), `Confidentialite` (1). Tous convertis en `Link`. Un `<a>` de `TransactionDetail` en template literal a été converti aussi.

**5.2 Chargements silencieux.** `configError` était extrait de `usePaymentConfig` dans `Deposit.jsx` et `Withdraw.jsx` **et n'était affiché nulle part**. Panne de l'Edge + échec du repli = étape vide sans explication. L'erreur est maintenant affichée avec un bouton « Réessayer » (`role="alert"`). Ajout des états « chargement » et « aucun bookmaker disponible », qui n'existaient pas : pendant le chargement, la page montrait un cadre vide.

**5.3 404 et ErrorBoundary.** La route joker faisait `<Navigate to="/" replace />` : une URL inexistante renvoyait l'accueil sans message. Remplacée par une vraie page 404 affichant l'adresse fautive. `ErrorBoundary` ajouté à la racine — sans lui, une exception de rendu laissait une **page blanche**. *(Limite assumée : il n'attrape pas les rejets de promesse ni les erreurs de gestionnaire d'événement. Le statut HTTP reste 200, une application en page unique ne pouvant pas le changer sans règle de réécriture.)*

**5.4 Classes Tailwind dynamiques.** `border-${…}` dans `Transactions.jsx` et `TransactionDetail.jsx` : Tailwind lit le source, une classe assemblée à l'exécution n'existe dans aucun fichier, donc `border-success-100` n'était **jamais générée** — badges sans bordure. `cfg.bg.replace('50','100')` dans `AdminDashboard.jsx` : même défaut, pastilles sans fond. Remplacés par des tables écrites en toutes lettres, et **vérifiés dans le CSS produit**.

### Bugs trouvés par le linter, pas par le banc

ESLint (`no-undef`) a révélé **`AdminUsers.jsx:44` : `supabase` utilisé sans import**. Tout appel de `getToken()` aurait levé une `ReferenceError`. Fonction morte de surcroît — `invokeEdge` attache déjà le jeton. **Supprimée.** Cinq autres copies mortes de `getToken` retirées de `AdminSurveillance`, `AdminAnnouncements`, `AdminConfig`, `AdminTransactions`, `AdminDashboard`.

### Deux erreurs de ma propre mesure, corrigées

1. **`Content-Range` non transmis par la passerelle du banc.** Le correctif du `count` paraissait inopérant : la passerelle de test retirait l'en-tête dont `supabase-js` tire `count`. Le défaut était dans **mon banc**, pas dans le code. Passerelle corrigée → 2.1b/d/f/h passent.
2. **`overflow-hidden` retiré par erreur** du bouton retour : le balayage `btn-scan::before` débordait et laissait une tache grise flottante (visible en capture). Rétabli.

---

## 3. Migrations créées et statut

| Migration | Statut | Vérification |
|---|---|---|
| `014_purge_otp_terminal.sql` | **Créée, NON appliquée en production** | testée sur base jetable `jaspay_014` : `UPDATE 2`, 2ᵉ passage sans effet, `pending→completed` ⇒ OTP NULL, `processing` ⇒ OTP conservé, `rejected` ⇒ purgé |
| `012_hygiene_revoke_anon_tables.sql` | **Non suivie par git, non appliquée** | inchangée |
| `013_r6_protection_finale.sql` | **Poussée sur GitHub, NON appliquée** (`triggers R6 = 2`, `fonctions 013 = 0`) | inchangée |
| 010 / 011 | appliquées antérieurement | **non modifiées** |

**Aucun `supabase db push`. Aucun déploiement Edge.** Le relevé du LOT 4 est dans `docs/ETAT-MIGRATIONS-LOT4.md`.

---

## 4. Tests exécutés et résultats exacts

| Suite | Commande | Résultat |
|---|---|---|
| Banc LOT 1 + 2.1 (Deno, PostgREST local) | `cd /home/user/e9-bench/lot1 && deno run --allow-all run-lot1.js` | **37 PASS / 0 FAIL** |
| Rédaction OTP | `deno run --allow-read supabase/functions/_shared/redaction.test.mjs` | **37 PASS / 0 FAIL** |
| Tests unitaires client | `cd client && npm test` | **2 fichiers, 22 + 39 = 61 PASS / 0 FAIL** |
| ESLint | `cd client && npm run lint` | **0 erreur**, 31 avertissements (`no-unused-vars`) |
| Build | `cd client && npm run build` | **succès**, 3,69 s |
| Navigateur réel (Playwright, réseau intercepté) | `node /home/user/uitest/captures-lot223.mjs` | **18 PASS / 0 FAIL** |

**Détail du banc LOT 1 :** 2.1a→j, **357 utilisateurs lus en 2 pages**, total serveur 357, défaut serveur 50 lignes, filtre par rôle cohérent, 401 sans JWT.

**Détail du navigateur :** deux onglets `role=tab`, un seul panneau visible, bascule effective, libellé de retour mesuré à 137 px / opacité 1, bouton de menu visible à 375 px, 7 entrées mobiles, Échap ferme, 3 images de marque, 5 ressources en 200, 3 logos de bookmaker chargés, total 357 affiché, **aucune erreur JavaScript**.

---

## 5. Problèmes résiduels

1. **`payment_instructions`, `admin_whitelist`, `rate_limit_attempts` ne sont créées par aucune migration.** Structure non recopiée : le LOT 4.2 imposait l'arrêt en cas d'écart. Détail et recommandation dans `docs/ETAT-MIGRATIONS-LOT4.md`.
2. **Aucune migration 008** dans la séquence (007 → 009). Signalé, non corrigé : renuméroter réécrirait l'historique.
3. **31 avertissements ESLint** `no-unused-vars` : variables assignées et non relues (`data` de `invokeEdge` dont le corps est ignoré). Aucun effet fonctionnel, non traités pour ne pas élargir le diff.
4. **`AdminLayout.jsx` : l'e-mail et le rôle sont masqués sous 640 px** pour laisser la place au bouton de menu. L'information reste accessible par la page, mais elle n'est plus visible dans l'en-tête mobile — choix assumé, à valider.
5. **`ErrorBoundary` ne couvre pas les rejets de promesse.** Aucune collecte d'erreur serveur n'existe ; en ajouter une serait un nouveau service, hors périmètre.
6. **Le statut HTTP d'une URL inconnue reste 200** (application en page unique).
7. **Aucune instruction `withdrawal` en base** (2 lignes, toutes `deposit`) : le parcours de retrait fonctionne mais n'affiche pas de procédure de paiement.
8. **`ussd_instructions` est NULL pour les quatre opérateurs** : le code lit et affiche un repli, il n'invente rien.

---

## 6. Fonctionnalités bloquées

| Bloqué par | Fonctionnalité |
|---|---|
| Autorisation requise | Application de 014, de 012 et de 013 en production ; `supabase db push` |
| Relevé de structure à faire | Reconstruction des trois tables non versionnées |
| Décision utilisateur | Activation définitive des logos (droits de marque), syntaxe USSD, cadrage des phases suivantes |
| Donnée absente en base | Instruction de retrait, codes USSD |
| Hors périmètre | Collecte centralisée des erreurs frontend |

---

## 7. Captures

Dossier `/home/user/captures/` :

| Fichier | Montre |
|---|---|
| `lot2-2-surveillance-audit.png` | onglet Journaux d'audit actif |
| `lot2-2-surveillance-sessions.png` | bascule sur Sessions admin, dates correctes |
| `lot2-3-retour-admin.png` | retour « Retour à l'accueil » lisible sans survol |
| `lot2-4-nav-mobile.png` | menu mobile ouvert à 375 px, 7 entrées, icônes SVG |
| `lot2-1-admin-users-pagination.png` | liste paginée, total 357 |
| `lot3-1-wordmark-375.png` | mark carré à 375 px, pas de wordmark écrasé |
| `lot3-1-wordmark-1440.png` | wordmark complet en desktop |
| `lot3-2-logos-depot.png` | 1xBet, MelBet, 1Win rendus, wordmark transparent |

**Nature de ces captures :** rendu du **build local** dans un navigateur réel, avec appels Supabase et Edge **interceptés**. Ce ne sont **pas** des captures de production : aucune requête n'a quitté le navigateur, aucun compte réel n'a été utilisé.

---

## 8. Phase suivante proposée

1. **Revue du diff** (27 fichiers modifiés, 16 créés) — aucun commit tant que la validation n'est pas donnée.
2. **Décisions attendues :** e-mail masqué dans l'en-tête mobile, activation définitive des logos, autorisation d'application des migrations.
3. **Relevé de structure** des trois tables non versionnées sur base **isolée**, puis migrations 015-017 idempotentes.
4. **Nettoyage des 31 avertissements ESLint**, si souhaité.
5. **LOT 4.1** : historique USSD — impossible sans la documentation source ; à fournir.

*Rien n'a été poussé, rien n'a été déployé, aucune donnée de production n'a été modifiée.*
