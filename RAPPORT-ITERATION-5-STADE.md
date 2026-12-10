# Itération 5 — La plateforme EST le bouton

**Base** : `cfe1dcf` · Aucune route métier, aucune règle RLS, aucun appel Supabase, aucun Edge Function touché.

---

## 1. Ce qui a été fait

| # | Demande | État |
|---|---|---|
| 1 | Supprimer les cadres/panneaux latéraux translucides | ✅ retirés du décor **et** remplacés par deux cartes HTML propres |
| 2 | Luminosité et contraste « comme la référence » | ✅ décor nettoyé, aucun voile latéral, projecteurs et pelouse intacts |
| 3 | Barre d'onglets remontée en tête de page | ✅ au-dessus de la scène, logo JASpay à gauche |
| 4 | Pastille bleue sur l'onglet sélectionné | ✅ dégradé bleu électrique `#2f86d8 → #1f6fbe` |
| 5 | Ne pas ajouter le bouton mode sombre | ✅ absent |
| 6 | Icônes « modèles à jour » par onglet, sur tout le site | ✅ 8 icônes 3D dessinées (portefeuille avec billets, pièces, horloge…) |
| 7 | Conserver le flou translucide derrière la barre | ✅ la barre garde son dégradé de bas de page |
| 8 | Supprimer les icônes flottant au-dessus des plots | ✅ **doublon éliminé** : plus aucune icône HTML sur les plots |
| 9 | Intitulés intégrés sur la face avant des plots | ✅ noms gravés (ombre noire + liséré néon + cisaillement) |
| 10 | Toute la surface du plot est cliquable | ✅ le `<button>` épouse le rectangle mesuré du socle |
| 11 | Le ballon continue vers le plot choisi | ✅ trajectoires et caméra inchangées |
| 12 | Pas de route « Donation » inventée | ✅ rien créé |

### Décision importante, prise avec l'accord du propriétaire
Les **icônes peintes dans le décor** (portefeuille, horloge, flèche, maison,
silhouette) sont **conservées**. Ce sont elles qui portent le pictogramme ; le
doublon supprimé est celui de la **couche HTML** qui les recouvrait. Aucune
icône n'est donc redessinée sur le décor.

---

## 2. Fichiers modifiés

**Décor et ressources**
- `src/assets/images/stadium/stadium-decor.webp` — 1376×768, **238 Ko** : panneaux latéraux effacés, slogan effacé puis repeint net, icônes des plots intactes.
- `src/assets/icons/*.webp` — **nouveaux** : 8 icônes 3D (wallet, coin, arrow-up, clock, home, user, handshake, shield).
- `src/assets/images/stadium/stadium-plot-accueil.webp` — **nouveau** (réserve, non utilisé).

**Géométrie**
- `stadium.js` — `PLOTS_PAYSAGE` (rectangles mesurés au pixel), `PLOTS_PORTRAIT`, `PLATEFORMES` recalées, `x/y/w/h` par destination, nouveaux points d'arrêt du ballon.
- `useStadiumCamera.js` — `destinationPortrait()` renvoie la géométrie du plot.

**Composants**
- `StadiumDestination.jsx` — réécrit : le bouton **est** le plot, nom gravé, plus d'icône.
- `StadiumNavigation.jsx` — barre d'onglets haute + logo.
- `StadiumBandeaux.jsx` — **nouveau** : « Sécurisé & Fiable » et « Besoin d'aide ? » en HTML, lien WhatsApp réel.
- `StadiumZoom.jsx` — le zoom d'ouverture agrandit l'icône 3D.
- `StadiumHud.jsx` — allégé (le bloc « Bonjour » faisait doublon avec la barre).
- `StadiumAccueil.jsx` — barre en tête, bandeaux montés.
- `stadiumIcons.js` — **nouveau** : résolution des pictogrammes.
- `stadium.css` — bloc « destination » réécrit, barre haute, bandeaux, portrait.

---

## 3. Mesures et tests

| Test | Résultat |
|---|---|
| ESLint | **0 erreur** |
| `npm test` | **52 / 52** |
| `vite build` | ✅ 4,1 s |
| `verif-iteration5.mjs` (**nouveau**) | **16 / 16** |
| `geo-final.mjs` — 40 trajectoires | ✅ **aucune traversée de plot** |
| `verif-coherence.mjs` | **4 / 4** |
| `verif-phase3-stadium.mjs` | **9 / 9** |
| `shot-mobile.mjs` (390 / 820) | **0 chevauchement** |
| `verif-pages-main.mjs` (9 pages × 3 formats) | **TOUT EST VERT** |

Détail des contrôles de l'itération :
- 5 plots = 5 `<button>` réels ;
- **0** `<svg>`/`<img>` dans les plots (doublon supprimé) ;
- 5 noms gravés présents dans le DOM ;
- zones de clic : **199×79 à 293×129 px** (toutes ≥ 100×60) ;
- barre d'onglets : `y = 0`, scène : `y = 62` → **aucun recouvrement** ;
- pastille bleue effective sur `aria-current="page"` ;
- clic sur le plot « Dépôt » → animation **puis** ouverture de `/depot` ;
- aucun débordement horizontal à 390 / 820 / 1440 / 1920 px.

---

## 4. Points à valider par le propriétaire

1. **Ordre des onglets** : `Accueil · Dépôt · Transactions · Retrait · Mon compte`.
   L'ordre du décor est `Dépôt · Transactions · Retrait` en V ; celui de la
   maquette est `Accueil · Dépôt · Retrait · Transactions`. C'est un ordre par
   défaut, modifiable en une ligne si besoin.
2. **Bandeaux latéraux** : ils étaient peints dans l'image. Ils sont désormais
   en HTML — texte net à toute résolution, et le bouton d'aide **ouvre vraiment**
   WhatsApp. Le numéro de support (`SUPPORT_WHATSAPP`) est un **placeholder**
   `+226 00 00 00 00` : à remplacer par le vrai numéro.
3. **Icônes 3D du reste du site** : les 8 icônes sont livrées et utilisées dans
   la scène. Leur déploiement sur les autres pages (Dépôt, Retrait,
   Transactions, Mon compte, Admin) se fait page par page — à faire dans un
   prochain lot pour ne pas mélanger les vérifications.
4. **Portrait** : les plots redeviennent des cartes posées à plat (le décor en
   perspective n'existe pas en portrait). Trois rangées, 0 chevauchement.

## 5. Points restants / limites connues

- Le ballon passe **devant** les noms lors des trajets les plus bas (il reste
  sous les plots, mais son disque peut effleurer un nom sur « Accueil »). Aucun
  trajet ne traverse un plot : vérifié sur les 40 trajets.
- `stadium-logo.webp` pèse 48 Ko pour un bandeau de 30 px de haut : il peut être
  ré-encodé en 600 px de large (≈ 12 Ko) lors du prochain passage.

---

# Itération 6 — Résolution, barre complète, branchement des icônes

## A. Audit des images (fait AVANT toute modification)

| Fichier | Avant | Après | Décision |
|---|---|---|---|
| `stadium-decor.webp` | 1376×768 · 233 Ko | **2752×1536 · 608 Ko** | 2× pour le Retina ; le 1376 reste servi en `1x` |
| `stadium-decor-hd.webp` | — | **2752×1536 · 608 Ko** | variante `2x` du `srcset` |
| `stadium-ball.webp` | 202×202 · 13 Ko | **404×404 · 31 Ko** | affiché 115 px → il fallait 230 px mini |
| `stadium-logo.webp` | 1290×200 · 47 Ko | inchangé | correct (déjà surdimensionné pour 30 px) |
| `stadium-decor-portrait.webp` | 550×764 · 109 Ko | inchangé | utilisé seulement en tablette portrait |
| icônes 3D | — | 10 × 320×320 · 5-9 Ko | + `gear.webp` (engrenage) |

**Source réelle du décor** : `uploads/JASpay au cœur du stade numérique-4.png`
(1672×941, vrai PNG 3,3 Mo). Le décor livré en est une recomposition 16:9 à
partir de cette image — pas une capture d'écran de l'application.

**Ce que le 2× est, et ce qu'il n'est pas** : c'est le MÊME décor rééchantillonné
en Lanczos + accentuation douce (unsharp 1,22) + saturation +2 %. Il ne recrée
pas de détail photographique absent : aucun outil ne peut inventer le public ou
les brins d'herbe. Ce qu'il apporte réellement, c'est la **suppression de
l'agrandissement au-delà de la définition** sur les écrans Retina, qui était la
vraie cause de l'aspect « capture agrandie ». Pour aller plus loin il faudrait
une nouvelle image source en ≥ 2560 px — décision à prendre.

## B. Corrections demandées

- **Ordre des onglets conservé** (Accueil · Dépôt · Transactions · Retrait · Mon compte) ; style de la maquette repris.
- **Barre complète et centrée** : logo | onglets | cloche · filet · avatar · « Bonjour ».
- **Icône de profil + Bonjour** ajoutés à droite, avec initiales de l'utilisateur.
- **Noms des plots en blanc pur** (`#ffffff`) — plus aucun teinté bleut/grisé.
- **Slogan sous le ballon** : police réduite de 43 px à **37 px**, et **trait vert néon** ajouté dessous.
- **WhatsApp** : `https://wa.me/22897289785` (remplace le placeholder).
- **Icônes 3D déployées** : barre du stade (+ engrenage sur Administration) et `PageShell` de toutes les pages réelles.

## C. Technique

- `srcSet` + `sizes="100vw"` sur le décor : `1376w` et `2752w`, le navigateur choisit — un seul fichier est téléchargé.
- Aucun filtre CSS ajouté sur le décor ; le flou du fond cinéma est inchangé.
- Le décor, les plots, les noms, le ballon, les bandeaux et les effets restent des calques séparés.

## D. Tests (rejoués après chaque étape)

ESLint **0** · `npm test` **52/52** · build **3,6 s** · `verif-iteration5` **16/16** ·
9 pages × 3 formats **TOUT EST VERT** · mobile/tablette **0 chevauchement** ·
40 trajectoires **sans traversée** · cohérence **4/4** · phase 3 **9/9**.

## E. À trancher

1. Faut-il commander/refaire un décor source en **2560 px ou plus** ? C'est la seule façon d'obtenir un vrai gain de détail (le 2× actuel n'en invente pas).
2. L'image `1x` reste à 608 Ko (même fichier que le 2×). Si la consommation mobile devient un sujet, on peut réencoder un `1x` à 1376 px et ~230 Ko.
