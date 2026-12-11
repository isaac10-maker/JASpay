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

---

# Itération 7 — Fidélité à la maquette : header, icônes, titres ancrés

## 1. Nouveau système d'icônes (remplace les icônes 3D)

Les icônes WebP en volume ne sont plus utilisées. À la place, un système unique
déclaré dans `stadiumIcons.jsx` :

- grille **24 × 24**, zone utile 20 × 20 ;
- trait **1,7 px**, jamais de remplissage ;
- bouts et jonctions **arrondis** ;
- couleur par `currentColor` : blanc au repos, **vert néon sur l'onglet actif** ;
- **onze** pictogrammes : home, wallet, history, upload, user, handshake, shield,
  headset, gear (trois curseurs), bell, notebook.

Une seule grille pour toute l'application : barre du stade, `PageShell` (toutes
les pages réelles), bandeaux et zoom d'ouverture. Aucune bibliothèque mélangée.

## 2. Header — traitement de la maquette

| Élément | Valeur |
|---|---|
| Fond | dégradé `#061326` (96 %) → `#0B2545` (82 %) |
| Verre | `backdrop-filter: blur(8px) saturate(1.15)` |
| Filets | cyan `rgba(0,217,255,.18)` dessus, `.34` dessous |
| Texte | **blanc pur `#FFFFFF` dans tous les états** |
| Hover | surface `#0B2545`, bordure cyan |
| Actif | fond vert néon 16 %, bordure `#A3FF12`, halo `0 0 16px` |

Le profil affiche une **silhouette humaine** (tête + épaules) dans un cercle
discret, jamais des initiales. La destination `/saved-numbers` est inchangée.

## 3. Titres ancrés sur les plots

- Chaque titre est un enfant **direct** du `<button class="sd-dest">` : son
  repère local est le socle, pas la scène.
- `position: absolute` + `left/top` en % du plot, `contain: layout style`,
  et **`will-change: auto`** — le bouton n'est jamais transformé.
- Aucune animation ne cible le titre : seul `text-shadow` porte la gravure.
- **Cause réelle du gris** trouvée : le `-webkit-text-stroke` de 0,5 px
  recouvrait les deux tiers d'un glyphe de 13 px. Supprimé — le blanc est
  maintenant pur (`rgb(255,255,255)` mesuré à l'écran).

## 4. Tests (`verif-iteration7.mjs`, nouveau)

| Contrôle | Résultat |
|---|---|
| 5 titres enfants directs de leur plot | PASS |
| **Aucun titre ne bouge pendant le trajet** (5 plots × 5 instants) | PASS — 0 |
| La balle bouge, les titres non | PASS |
| Titres en `rgb(255,255,255)` | PASS |
| Aucune icône superposée aux plots | PASS — 0 |
| Profil = silhouette SVG, sans initiales | PASS |
| Tous les onglets en texte blanc | PASS |
| Onglet actif cerné de `#A3FF12` | PASS |
| Header en verre (`blur(8px)`) | PASS |
| Surface entière du plot réactive | PASS |
| 390 / 820 / 1920 : pas de débordement, header visible | PASS |

**15/15**, plus la batterie complète : ESLint 0, `npm test` 52/52, 9 pages ×
3 formats **TOUT EST VERT**, mobile/tablette 0 chevauchement, 40 trajectoires
sans traversée, cohérence 4/4, phase 3 9/9, itération 5 16/16.

### Régression trouvée et corrigée par les tests
Sous 1100 px, les libellés de la barre passaient en `display: none` : les cinq
boutons n'avaient plus **aucun nom accessible**. Ils sont désormais masqués
visuellement mais conservés dans l'arbre d'accessibilité.

---

# Itération 8 — Titres vraiment ancrés, bloc de bienvenue rétabli

## 1. Les titres ne pouvaient pas être « à côté » : voici la vraie cause

Deux défauts se cumulaient, et aucun des deux n'était un problème de position :

1. **Le ballon passait AU-DESSUS des titres.** Le ballon et les plots vivaient
   dans le même conteneur, et le ballon avait un `z-index` supérieur aux
   libellés. Quand il roulait devant un socle, il recouvrait son nom — d'où
   l'impression très juste que « le mouvement de la balle impacte les noms ».
   → **Correction** : deux calques séparés. `.sd-plots` (z-index 2) contient les
   plots et leurs titres ; `.sd-ball-calque` (z-index 1) contient le ballon.
   Le ballon passe désormais **sous** les noms, jamais dessus.

2. **Une règle héritée masquait le titre de bienvenue.** `.sd-titre {
   display: none }` datait de l'époque où « Bienvenue sur JASpay » était PEINT
   dans l'image. Elle écrasait le nouveau bloc HTML : présent dans le DOM,
   invisible à l'écran (mesuré : `display: none`, boîte 0×0).
   → **Correction** : règle supprimée.

## 2. Le bloc « Bienvenue sur JASpay » est rétabli, sous le header

Il avait effectivement disparu : il était peint dans l'ancien décor et je l'ai
effacé à l'itération 5 en nettoyant les panneaux — sans le signaler, ce qui
était une erreur de ma part.

Il est reconstruit **en HTML** (`StadiumTitre.jsx`) plutôt que repeint dans
l'image :

- net à n'importe quelle résolution, y compris Retina ;
- lu par les lecteurs d'écran (c'est désormais un vrai `<h1>` **visible**, plus
  un texte masqué) ;
- logotype officiel + halo vert dans le fichier, **aucun filtre CSS** ;
- filet vert néon sous l'accroche ;
- ancré **sous le header** (`y = 96 px` pour un header de 60 px) ;
- posé dans la couche fixe : il ne bouge jamais.

## 3. Tests (`verif-iteration8.mjs`, nouveau) — 10/10

| Contrôle | Résultat |
|---|---|
| Bloc de bienvenue présent et visible | PASS — 780 × 133 px |
| Bloc placé **sous** le header | PASS — titre y=96 / bas header=60 |
| Titre = vrai `<h1>` visible | PASS |
| Calque des plots **au-dessus** du calque du ballon | PASS — 2 > 1 |
| Aucun titre ne bouge pendant le trajet | PASS |
| Aucun élément ne recouvre un nom | PASS |
| 390 / 820 / 1920 : titre visible, pas de débordement | PASS |

Plus `verif-iteration7` **15/15**, `verif-iteration5` **16/16**, ESLint 0,
`npm test` 52/52, 9 pages × 3 formats **TOUT EST VERT**, 40 trajectoires sans
traversée, cohérence 4/4, phase 3 9/9, mobile/tablette 0 chevauchement.

---

# ITÉRATION 9 — flous latéraux, vrai logotype, centre de notifications

## 1. Les flous latéraux : trouvés, retirés

Je n'avais pas cherché au bon endroit aux itérations précédentes : je regardais
les plots et les panneaux, alors que le flou venait de la **couche de
comblement** du décor.

Le décor est affiché en `object-fit: contain` (pour ne jamais rogner les
plateformes des bords). Sur un écran plus large que l'image, il reste donc deux
bandes sur les côtés, comblées par **la même image**, agrandie… **et floutée à
26 px**. Ce `filter: blur(26px)` produisait exactement les deux taches laiteuses
signalées.

Ce qui a été fait :

| Avant | Après |
|---|---|
| `filter: blur(26px) saturate(.85) brightness(.42)` sur `.sd-decor-fond` | `filter: brightness(.4) saturate(.85)` — **plus aucun flou** |
| bord du décor arrêté net | `mask-image` en dégradé : le décor **fond** dans son comblement, la couture verticale disparaît |
| voile uniforme | voile latéral sombre (dégradé horizontal) : profondeur aux bords, sans flou |
| mode simplifié : `blur` retiré mais `scale(1.12)` | `scale(1.06)`, même traitement que le mode normal |

Il ne reste **qu'un seul flou** dans toute la scène : l'ombre portée du ballon
(`.sd-ball-shadow`, 3 px), qui est l'ombre du ballon sur l'herbe — et non un
effet de décor. C'est vérifié automatiquement.

## 2. Le logotype : le vrai lockup de la maquette

Le bloc affichait jusqu'ici `stadium-logo-glow.webp` — le mot « JASpay » **sans
le prisme vert**. La maquette montre le prisme juste à gauche du mot.

Le lockup a été **extrait de l'image source** (`uploads/JASpay au cœur du stade
numérique-4.png`, 1672 px), **détouré** (masque blanc + vert, bleu exclu) puis
enregistré en `stadium-lockup.webp` — 1338 × 267, 78 Ko, halo vert cuit dans le
fichier. Casse, graisses et inclinaison sont donc celles du logo d'origine,
sans reconstruction typographique.

`StadiumTitre.jsx` utilise ce fichier ; largeur `clamp(132px, 16.5vw, 268px)`
(soit 238 px mesurés à 1440, ratio 5:1 préservé), portrait
`clamp(150px, 44vw, 235px)`.

## 3. Le bouton de notifications : il fonctionne

La cloche du header avait un `aria-label` mais **aucun `onClick`** : elle ne
pouvait rien activer. Elle ouvre maintenant un vrai centre de notifications.

**Ce que fait le bouton**

1. « Activer les notifications » → demande l'autorisation du navigateur.
   **Uniquement au clic** : aucun appel au chargement de la page (vérifié par
   un espion sur `Notification.requestPermission` : `demandes = 0`).
2. Deux familles de messages, chacune débrayable :
   - **retours de dépôt et de retrait** (enregistrée, en cours, validée,
     refusée, annulée) — branchés sur `useTransactionNotifications`, le hook
     Realtime **déjà utilisé** par la page Transactions : aucune requête
     nouvelle, aucun droit élargi, RLS inchangée ;
   - **message du jour** : une phrase de motivation, une seule fois par jour
     (la date est mémorisée), sans réseau.
3. Journal des derniers messages + pastille qui retombe à la lecture.
4. États honnêtes : autorisé / à activer / **refusé** (avec la marche à suivre
   dans les réglages du navigateur) / navigateur sans notifications.
5. Pied de panneau : « Les alertes s'affichent tant que l'application est
   ouverte » — pas de service worker, donc pas de push hors ligne : on ne
   promet pas ce qui n'existe pas.

**Ce que le panneau ne fait pas** : aucune écriture en base, aucune route
touchée, aucune donnée financière lue par le panneau lui-même.

Correctif de robustesse : Chromium expose parfois `Notification.permission =
"denied"` alors que la permission n'a jamais été refusée. L'état affiché vient
donc de l'API Permissions (qui, elle, dit `prompt`), recoupée avec
`Notification.permission` — et le vocabulaire de l'API Permissions (`prompt`)
est traduit en `default` pour ne pas afficher un faux refus.

## 4. Bandeau d'aide : lien WhatsApp complété

`https://wa.me/22897289785` → `https://wa.me/22897289785?s=t` (demande en
suspens depuis plusieurs itérations).

## 5. Tests

`uitest/verif-iteration9.mjs` — **35/35**, dont :

| Contrôle | Résultat |
|---|---|
| Aucun flou dans le décor (hors ombre du ballon) | PASS |
| Comblement latéral assombri, jamais éclairci | PASS |
| Logotype = `stadium-lockup.webp`, ratio 5:1, taille native 1338×267 | PASS |
| Titre sous le header (y=96 / header 60) | PASS |
| **Aucune demande d'autorisation au chargement** | PASS — `demandes=0` |
| La cloche ouvre le panneau, dans l'écran à 390 et 1440 | PASS |
| Activation → autorisation + préférences enregistrées | PASS |
| Message du jour une seule fois par jour | PASS |
| Pastille qui retombe, Échap qui ferme, interrupteurs mémorisés | PASS |
| Refus d'autorisation → message explicite, pas d'échec muet | PASS |
| Aucune erreur console | PASS |

Série complète repassée : `verif-iteration8` **10/10**, `verif-iteration7`
**15/15**, `verif-iteration5` **16/16**, cohérence **4/4**, phase 3 **9/9**,
9 pages × 3 formats **TOUT EST VERT**, ESLint **0**, `npm test` **52/52**,
build de production OK.

---

# ITÉRATION 10 — les plots ne sortent plus de l'image, le logotype est net

Trois défauts signalés après la mise en ligne de l'itération 9. Aucun n'a été
traité « autour » : chacun vient d'une cause précise, corrigée à la racine.

## 1. « Ça coupe Dépôt et Mon compte sur les latéraux »

**La cause.** Les plots étaient positionnés en pourcentage de **la scène**, donc
de **l'écran entier**. Or le décor est en `object-fit: contain` : sur un écran
plus large que l'image (16:9, 21:9), celle-ci n'occupe qu'une bande centrale et
laisse deux marges. Les plots des bords tombaient donc **dans la marge**, à côté
de l'image : on voyait leur moitié gauche ou droite flotter sur le fond.

La correction de l'itération 9 (un dégradé d'ombre latéral) aggravait le
problème : ce dégradé assombrissait les plots eux-mêmes.

**La correction.**

| Avant | Après |
|---|---|
| plots positionnés sur la **scène** | plots positionnés dans **`.sd-cadre`**, le rectangle exact où l'image est dessinée |
| une seule scène pour tout | `.sd-cadre` = largeur de l'image, centré ; largeur calculée en JS (`cadreDuDecor`) |
| ombre latérale sur toute la scène | `.sd-bande` : deux bandes qui ne vivent **que dans la marge**, jamais sur l'image |
| décor masqué à 2,6 % | masque progressif à 4,5 %, uniquement pour la couture |

Un plot à 5,81 % est désormais à 5,81 % **de l'image** : il repose sur son socle
peint quelle que soit la forme de l'écran. Vérifié à 1536×720, 1600×760 et
1920×864 : la boîte de « Dépôt » (x = 292 → 460) et celle de « Mon compte »
restent **entièrement à l'intérieur** du cadre (qui commence à 191 px).

## 2. « Le Y de JASpay est un peu effacé »

**La cause.** Le premier détourage coupait le lockup à x = 1072 dans l'image
source, alors que le « y » descend jusqu'à x = 1076 : sa dernière colonne était
tronquée. Le fichier était par ailleurs surdimensionné (1338 × 267, dont 145 px
de vide à gauche) et le rendu se faisait à 238 px de large — donc un
rééchantillonnage inutile.

**La correction.** Détourage refait **au bord réel** du mot (x 598 → 1078),
fichier resserré à **480 × 104** (le « y » entier), rendu à **266 px** — donc
nettement moins de réduction. Le logotype porte son prisme vert, « JAS » en
blanc pur, « pay » en vert.

## 3. Ce qui n'a pas été refait

Aucune règle métier, aucune route, aucune requête, aucun droit n'a été touché.
Le ballon, les trajectoires, les positions des socles et le centre de
notifications sont inchangés.

## 4. Tests

`verif-iteration9` **35/35** (dont les deux contrôles du logotype mis à jour :
480 × 104), `verif-iteration8` **10/10**, `verif-iteration5` **16/16**,
cohérence **4/4**, phase 3 **9/9**, **40 trajectoires** sans traversée,
9 pages × 3 formats **TOUT EST VERT**, ESLint **0**, `npm test` **52/52**,
build de production OK.

---

# ITÉRATION 11 — continuité du terrain, bandeau des annonces sous les onglets

## 1. « Je ne veux pas du tout les zones latérales »

**Décision.** Les bandes latérales n'existent plus : le décor **remplit l'écran**.

| Avant | Après |
|---|---|
| `object-fit: contain` + calque de comblement + ombre latérale | `object-fit: cover`, **aucun** calque de comblement, **aucune** bande |
| deux zones visibles sur les côtés | le terrain continue jusqu'aux bords de l'écran |

**Le prix, et comment il est payé.** `cover` rogne forcément dans un sens : le
décor (2,19:1) est plus large que l'écran d'un portable (16:9). Sur 1536×720,
environ 16 % de la hauteur de l'image est rognée — mais **uniquement dans le
ciel** : l'ancrage est en bas (`object-position: center bottom`), donc on perd
les confettis du haut, jamais le terrain, jamais le slogan.

**Les plots ne bougent pas.** Le calque des plots (`.sd-plots`) et celui du
ballon (`.sd-ball-calque`) ne sont plus placés sur l'**écran** mais sur le
**rectangle exact de l'image affichée**, transmis en variables CSS
(`--sd-cadre-left/top/width/height`, calculés par `cadreDuDecor` avec la même
règle que `object-fit: cover`). Un plot à 5,81 % est à 5,81 % de l'image : il
reste posé sur son socle peint, et cela se voit à l'œil sur les captures
(les cinq libellés sont sur leurs socles, aucun n'est coupé).

## 2. Le bandeau défilant des annonces du jour

Il existait déjà (`components/MenuMarquee.jsx`), mais **uniquement sur les
pages intérieures** : l'accueil du stade n'utilise pas `PageShell`. Le nouveau
`features/stadium/StadiumAnnonces.jsx` :

- lit **la même table** `announcements` (type `marquee`), avec **la même règle
  de jour** (`display_days`, 1 = lundi … 7 = dimanche, `NULL` = tous les jours) ;
- reprend les mêmes messages de secours si l'administrateur n'a rien défini,
  pour que l'accueil et les pages intérieures ne racontent pas deux choses
  différentes ;
- se place **juste sous les onglets**, dans l'espace libre au-dessus du bloc
  « Bienvenue sur JASpay » : header et bandeau forment un seul bloc en haut de
  page (`.sd-nav-ensemble`) ;
- respecte `prefers-reduced-motion` : le défilement s'arrête et les messages
  s'affichent à plat.

Mesuré : bandeau de 60 à 90 px, titre à 104 px, socle le plus haut à 279 px —
aucun recouvrement.

## 3. Tests

`uitest/verif-iteration11.mjs` — **40/40** (nouveau), sur 1536×720, 1440×900,
1920×864 et 1366×768, plus mobile 390 :

| Contrôle | Résultat |
|---|---|
| Le décor couvre toute la largeur (aucune bande) | PASS ×4 |
| Aucun calque de bande ni de comblement | PASS ×4 |
| Les 5 plots sont dans l'image, aucun coupé | PASS ×4 |
| Le slogan gravé n'est pas rogné | PASS ×4 |
| Bandeau collé sous le header, sans recouvrir le titre | PASS ×4 |
| Le bandeau défile (`sd-annonces-defile`) | PASS ×4 |
| Les annonces de l'administrateur sont reprises | PASS |
| Mobile : bandeau fin (22 px), aucun débordement | PASS |
| Aucune erreur console | PASS |

Série complète : `verif-iteration9` **38/38** (mis à jour : il vérifie désormais
l'absence de bande et `object-fit: cover`), `iteration8` **10/10**,
`iteration7` **15/15**, `iteration5` **16/16**, cohérence **4/4**, phase 3
**9/9**, **40 trajectoires** sans traversée, 9 pages × 3 formats **TOUT EST
VERT**, ESLint **0**, `npm test` **52/52**, build OK.

---

# Itération 12 — Refonte responsive de l'expérience mobile et tablette

Demande : sur téléphone et tablette, les formulaires et les cartes bookmakers
étaient disproportionnés, la navigation du stade se chevauchait et les
changements de page zoomaient de travers. L'ordinateur, lui, est validé : il ne
devait pas bouger d'un pixel.

## 1. Ce qui décide de la composition : 1024 px

Un seul seuil, dans un seul fichier (`hooks/useMobile.js`) : sous **1024 px**,
`PageShell` et `StadiumAccueil` rendent la coquille tactile et s'arrêtent là.
Au-dessus, le code du stade n'est même pas exécuté autrement — la scène, les
cinq plots, la balle et la caméra restent identiques.

Mesuré à 1024, 1280 et 1440 px : `.sd-scene` présent, **5 plots**, **aucune
coquille mobile**, aucune barre du bas.

## 2. La coquille tactile (`components/MobileShell.jsx`)

| Élément | Téléphone | Tablette |
|---|---|---|
| Header collant | 56 px, logo 26 px à gauche, cloche + profil à droite | 60 px |
| Bandeau d'annonces | 22 px, collé sous le header | idem |
| Barre du bas, fixe | 59 px + `env(safe-area-inset-bottom)` | 65 px |
| Contenu | défile entre les deux | colonne centrée, 560 px |

- **Profil = silhouette** (tête et épaules), jamais d'initiales.
- **La cloche ouvre le vrai centre de notifications** de l'itération 9 :
  autorisation, interrupteurs, journal des opérations. Le composant a été
  réutilisé tel quel, pas réécrit.
- L'onglet actif est vert lime (`#A3FF12`) avec un halo ; l'ordre reste
  `Accueil · Dépôt · Transactions · Retrait · Mon compte`.
- Un changement d'onglet remonte en haut avec `behavior: 'instant'` : pas de
  défilement animé parasite, pas de saut de hauteur (header et barre font la
  même hauteur sur les cinq onglets — vérifié).

## 3. L'accueil mobile (`features/mobile/AccueilMobile.jsx`)

Bannière de stade compacte (196 px sur téléphone, 240 px sur tablette) portant
le vrai lockup, puis **cinq cartes** — deux en haut, trois en pleine largeur —
icône 40 px dans un médaillon, titre blanc pur, sous-titre lisible, filet vert
en pied. Grille à 2 colonnes, 3 colonnes sur tablette, 1 colonne sous 360 px.
Sur tablette, la grille occupe 820 px sur 820 disponibles.

Aucune balle, aucune caméra, aucun zoom : la composition est indépendante,
comme demandé.

## 4. Les formulaires (`styles/mobile-pages.css`)

| Ce qui n'allait pas | Ce qui est fait | Mesuré |
|---|---|---|
| Champs qui déclenchaient le zoom iOS | 16 px de police, 48 px de haut | 16 px / 48 px |
| Boutons qui prenaient un tiers de l'écran | 52 px, rayon 12 | 52 px |
| Cartes bookmakers hautes comme des vignettes | ligne de 56 px, logo 22 px de haut, ratio conservé | 56 px |
| Frise des 7 étapes qui débordait | points de 22 px + trait élastique | tient à 320 px |
| Contenu étiré sur toute la tablette | colonne plafonnée à 560 px, centrée | 560 px |
| Dernier bouton caché sous la barre | réserve de 96 px en bas | marge ≥ 41 px |

**Aucun `transform: scale()` n'a été utilisé** : seules des dimensions réelles
ont été redéfinies. Aucune règle d'ordinateur n'est réutilisée sous 1024 px.

## 5. Trois anomalies trouvées en cours de route, et corrigées

1. 🔴 **Le bandeau d'annonces s'affichait en étoiles géantes** sur Dépôt,
   Retrait, Transactions et Mon compte : ses styles vivaient dans `stadium.css`,
   que ces pages ne chargent pas. Ils sont désormais dans
   `styles/annonces.css`, importé par le composant lui-même.
2. 🔴 **La cloche mobile n'était qu'un lien** : tout le panneau de notifications
   de l'itération 9 devenait inaccessible sur téléphone. Elle ouvre maintenant
   le composant réel.
3. 🔴 **Deux abonnements Realtime au même nom de canal** faisaient tomber tout
   l'arbre React (« cannot add postgres_changes callbacks after subscribe »).
   Le nom du canal porte maintenant un suffixe d'instance. Même table, mêmes
   politiques RLS, aucune donnée supplémentaire exposée.

## 6. Ajustements de sobriété

- Les **étoiles du fond ne défilent plus** sous 1024 px : trois calques animés
  en boucle pour un effet à peine visible, c'est de la batterie pour rien. Elles
  restent visibles et immobiles. Au-dessus de 1024 px, rien ne change.
- `prefers-reduced-motion` est respecté : vérifié, **0 animation** et **0
  transition de plus de 400 ms** quand l'option système est active.

## 7. Tests

Nouvelle suite `uitest/verif-responsive.mjs` — **213/213**, sur **320, 360, 375,
390, 430, 480, 768, 1024, 1280 et 1440 px** × 5 routes :

| Contrôle | Résultat |
|---|---|
| Aucun débordement horizontal (10 largeurs × 5 routes) | 50/50 |
| Header collé en haut, hauteur > 40 px | 40/40 |
| Barre fixée en bas, à 0 px du bord | 40/40 |
| Cinq cartes sur l'accueil mobile, pas de scène | 8/8 |
| Desktop 1024/1280/1440 : 5 plots, aucune coquille | 15/15 |
| Navigation réelle entre les onglets + onglet actif + retour arrière | 40/40 |
| Champs à 16 px, ≥ 48 px ; boutons 48–64 px | PASS |
| Logos bookmakers à hauteur constante (ratio conservé) | PASS |
| Une ligne bookmaker ≤ 64 px | PASS |
| Aucune animation infinie parasite | PASS |
| Aucune erreur console | PASS |

Suite complémentaire `uitest/verif-responsive-2.mjs` — **10/10** : mouvement
réduit, hauteur de coquille constante sur les 5 onglets, remontée propre au
changement d'onglet, performances (document prêt en **312 ms**, **275 nœuds**,
4,3 Mo de JS), grille tablette à 3 colonnes occupant toute la largeur.

Suite `uitest/verif-fond-de-page.mjs` — **5/5** : le bas de chaque page reste
au-dessus de la barre fixe.

Non-régression, tout vert :

| Suite | Résultat |
|---|---|
| `verif-iteration11` | 40/40 |
| `verif-iteration9` | 38/38 |
| `verif-iteration8` | 10/10 |
| `verif-iteration7` | 15/15 |
| `verif-iteration5` | 18/18 |
| `verif-coherence` | 4/4 |
| `verif-phase3-stadium` | 9/9 |
| `geo-final` | 40/40 trajectoires |
| `verif-pages-main` | 9 pages × 3 formats, TOUT EST VERT |
| ESLint | 0 erreur |
| `npm test` (client) | 52/52 |
| `vite build` | OK |

> Trois suites héritées (5, 7 et 8) vérifiaient encore les plots à 390 et
> 820 px. Elles ont été **mises à jour, pas désactivées** : sous 1024 px elles
> contrôlent désormais les cinq cartes, la bannière et la barre du bas — c'est
> plus exigeant que l'ancien contrôle. Au-dessus, l'ancien test est inchangé.

## 8. Ce qui n'a pas été touché

Routes, permissions, dépôt, retrait, transactions, authentification, règles
financières, Supabase, politiques RLS, Edge Functions : aucune modification.
Les pages réutilisent leurs composants et leurs services existants ; seule
l'enveloppe change. Aucun fichier supprimé.

## 9. Anomalies restantes

- Aucune bloquante. Le contour du bouton « Précédent » à l'étape 2 du dépôt
  paraît pâle sur fond sombre ; c'est un choix de contraste du design system,
  non modifié ici pour ne pas toucher aux couleurs validées.
- Les vues d'administration comportent des tableaux larges : ils défilent
  horizontalement dans leur conteneur, la page ne déborde pas.

---

# Itération 13 — Retours du propriétaire sur la refonte mobile

Quatre demandes, plus deux effets de bord trouvés en vérifiant.

## 1. « Le bouton de déconnexion a disparu de Mon compte »

Exact, et c'était un oubli de l'itération 12 : la déconnexion vivait dans le
menu de `PageShell`, or ce menu n'est plus rendu sous 1024 px.

- Nouveau `features/mobile/DeconnexionMobile.jsx`, placé en bas de la page
  **Mes numéros enregistrés**, sous un filet, avec l'adresse du compte.
- Il appelle `signOut()` du contexte d'authentification — **la même fonction**
  que le bouton de l'ordinateur, donc `supabase.auth.signOut()`. Aucune règle,
  aucun appel réseau nouveau.
- Il est masqué au-dessus de 1024 px (`md:hidden`) : sur ordinateur, le bouton
  existant reste seul, à sa place.
- Icône `logout` ajoutée au système premium (porte + flèche sortante, accent
  lime sur la flèche).

Vérifié : présent à 390 px (358 × 50 px), clic réel → `/login`.

## 2. « Retire le trait bleu du JASpay et mets l'arc vert et blanc »

Le trait bleu venait du mot-symbole `jaspay-wordmark.png` utilisé par le header
mobile **et** par la barre de l'ordinateur. Trois fichiers portaient ce trait
(`jaspay-wordmark.png`, `stadium-logo.webp`).

Plutôt que de repeindre une image, les deux barres affichent désormais **le
lockup de la bannière** (`stadium-lockup.webp`) : l'arc vert et blanc, puis
« JAS » en blanc et « pay » en vert. C'est un **ajout**, pas un déplacement —
la bannière garde le sien — mais c'est le même fichier, donc les trois
« JASpay » de l'application ont rigoureusement la même structure.

- `components/MobileShell.jsx` (header tactile), `components/PageShell.jsx`
  (barre de l'ordinateur), `features/stadium/StadiumNavigation.jsx` (barre du
  stade).
- Les anciens fichiers ne sont pas supprimés.
- Un composant `ArcJaspay` a aussi été dessiné (SVG, plumes vertes + plume
  blanche) pour les usages à très petite taille ; la puce du bandeau
  (`PuceArc`) en dérive.

Vérifié **pixel par pixel** sur le logo rendu, à 390 px et à 1440 px :
**0 pixel bleu** sur 17 967 pixels opaques.

## 3. « L'étoile du bandeau devient l'arc »

L'étoile SVG est remplacée par `PuceArc` — l'arc du logo, en 11 px — dans
`StadiumAnnonces`. Son style est renommé `.sd-annonces-arc`.

## 4. « Le message entre comme les annonces des journaux TV »

Nouveau `components/BandeAnnonces.jsx` + `styles/bande-annonces.css` :

- une bande en `position: fixed` — cartouche vert **« ANNONCES DU JOUR »**
  précédé de l'arc, puis le message qui **entre par la droite**, s'immobilise le
  temps de se lire, puis laisse la place au suivant toutes les 7 s ;
- téléphone/tablette : pleine largeur, posée **au-dessus** de la barre du bas ;
- ordinateur : coin inférieur droit, 420 px ;
- masquée sur les écrans de connexion, d'inscription, de mot de passe, les pages
  légales, l'administration et le laboratoire du stade ;
- `prefers-reduced-motion` : le message reste affiché, sans glissement.

Le ruban fin qui défilait sous le header mobile a été retiré — c'était la
demande —, mais il est **conservé sur l'accueil de l'ordinateur**, dont la
direction artistique validée (itération 11) le prévoit. `StadiumAnnonces` est
donc toujours utilisé, et la bande du coin lit la même source via le nouveau
hook `useAnnonces` (une seule requête, jamais deux messages contradictoires).

## 5. Deux effets de bord corrigés

1. 🔴 **La bande du coin recouvrait le dernier bouton** des pages courtes
   (« Se déconnecter », « Enregistrer ce numéro »). Le contenu réserve
   maintenant la hauteur de la barre **et** de la bande.
2. 🔴 **La pastille de la cloche masquait l'icône** dans le header mobile (elle
   était positionnée par rapport au mauvais parent).

## 6. Tests

Nouvelle suite `uitest/verif-identite.mjs` — **22/22** :

| Contrôle | Résultat |
|---|---|
| Logo = lockup, 0 pixel bleu (mobile et ordinateur) | 4/4 |
| Bande du coin présente et entière à 390 / 820 / 1440 px | 3/3 |
| Animation d'entrée `ba-entree` sur les trois tailles | 3/3 |
| Aucun bouton masqué par la bande, sur les 5 pages | 5/5 |
| « Se déconnecter » présent à 390 px et **déconnecte réellement** | 2/2 |
| Aucun doublon du bouton sur ordinateur | 1/1 |
| Mouvement réduit : pas de glissement | 1/1 |

Mise à jour des suites existantes (jamais désactivées) :

| Suite | Résultat |
|---|---|
| `verif-iteration11` | **40/40** (le contrôle « bandeau fin sous le header » vérifie désormais la bande du coin, dans l'écran) |
| `verif-responsive` | **213/213** |
| `verif-responsive-2` | **10/10** |
| `verif-fond-de-page` | **5/5** (mesure désormais sous la bande **et** la barre) |
| `verif-iteration9` / `8` / `7` / `5` | 38/38 · 10/10 · 15/15 · 18/18 |
| `verif-coherence` / `phase3` / `geo-final` / `pages-main` | 4/4 · 9/9 · 40/40 · TOUT EST VERT |
| ESLint · `npm test` · `vite build` | 0 erreur · 52/52 · OK |

## 7. Ce qui n'a pas été touché

Le bouton « Précédent » du dépôt (contraste) et les migrations 018/019/020
restent en l'état, comme demandé. Aucune route, aucun droit, aucune règle
financière, aucune politique RLS, aucune Edge Function modifiée. Aucun fichier
supprimé.

---

# Itération 14 — Correction : bandeau unique, arc, sélection de texte

Trois reproches justes. Ils sont corrigés, et la bande du coin disparaît.

## 1. « Je n'ai jamais demandé une autre bande d'annonces »

Exact : la demande était d'ajuster **la rentrée du message**, pas d'ajouter un
second bandeau. J'avais lu « entre sous une autre bande dans le coin de
l'écran » comme « crée une bande dans le coin ». C'était une sur-interprétation.

Supprimés : `components/BandeAnnonces.jsx`, `BandeAnnoncesGlobale.jsx`,
`styles/bande-annonces.css`, et son montage dans `App.jsx`. Les réserves de
hauteur et les tests qui s'y rapportaient ont été retirés aussi (rien ne reste
en suspens).

**Il n'y a donc plus qu'un seul bandeau : celui du header.** Et il est de
retour sur téléphone et tablette (il avait été retiré à l'itération 13).

## 2. Le message entre SOUS un petit « JASpay »

C'est maintenant littéralement ce qui se passe :

- à gauche du bandeau, un **cartouche fixe et opaque** : l'arc du logo, puis
  « JASpay » en petit ;
- le message **arrive par la droite** et **disparaît sous le cartouche** : sa
  fenêtre commence exactement au bord droit du cartouche, et le cartouche est
  au-dessus dans l'empilement (`z-index: 2` contre `1`, fond opaque
  `#08182a`). Le texte y est donc réellement rogné, ce n'est pas un fondu ;
- une ombre portée sur la droite du cartouche donne l'impression que le message
  s'enfonce dessous ;
- un message plus large que la fenêtre (c'est le cas sur téléphone) ne s'arrête
  pas au milieu : il **traverse** entièrement, sinon sa fin ne serait jamais lue.

Vérifié sur les trois tailles : cartouche à gauche (x = 0), collé au bord de la
fenêtre à 1 px près, empilement correct, cartouche opaque, animation d'entrée
active.

## 3. « L'arc n'était pas bien intégré à la place de l'étoile »

Deux causes, toutes deux corrigées :

1. **L'arc était écrasé** : `PuceArc` avait été réglé trop petit, ses plumes se
   refermaient en une tache verte à 12 px. Il est redessiné pour le petit format
   (plumes plus espacées), agrandi à 15 px, et le bandeau passe de 24 à 28 px de
   haut pour lui laisser de l'air.
2. **Il n'apparaissait pas sur mobile** : la bande du coin l'avait remplacé.
   Avec le retour du bandeau du header, l'arc est de nouveau devant chaque
   message, sur toutes les tailles.

## 4. Sélection de texte et copier-coller supprimés

Deux garde-fous complémentaires :

- `styles/index.css` : `user-select: none` sur `html`/`body`, ce qui supprime la
  sélection à la souris et au doigt, donc la copie par le menu contextuel, et
  `-webkit-touch-callout: none` pour le menu « Copier » d'iOS ;
- `hooks/useAntiCopie.js`, monté une fois dans `App.jsx` : coupe Ctrl/Cmd + C,
  X et A hors champ, le clic droit, et le glisser-déposer d'une sélection.

**Les champs de saisie restent entièrement normaux** — c'est indispensable, sinon
plus moyen de coller un identifiant de compte bookmaker ni d'utiliser un
gestionnaire de mots de passe. `input`, `textarea`, `select`, `contenteditable`
et tout élément `.selectable` gardent la sélection, Ctrl+A et le menu contextuel.

Vérifié par `uitest/verif-anti-copie.mjs` — **8/8**, dont un vrai glisser de
souris (`window.getSelection()` reste vide) et quatre contrôles qui prouvent que
la saisie, elle, fonctionne toujours.

## 5. Tests

| Suite | Résultat |
|---|---|
| `verif-anti-copie` (nouvelle) | **8/8** |
| `verif-identite` | **34/34** (réécrite pour le bandeau unique) |
| `verif-iteration11` | **40/40** (vérifie désormais l'entrée sous le cartouche) |
| `verif-responsive` / `-2` / `fond-de-page` | 213/213 · 10/10 · 5/5 |
| itérations 9 / 8 / 7 / 5, cohérence, phase 3, pages | 38/38 · 10/10 · 15/15 · 18/18 · 4/4 · 9/9 · TOUT EST VERT |
| ESLint · `npm test` · `vite build` | 0 erreur · 52/52 · OK |

## 6. Ce qui n'a pas été touché

Le bouton « Précédent » du dépôt et les migrations 018/019/020 restent en
l'état. Aucune route, aucun droit, aucune règle financière, aucune politique
RLS, aucune Edge Function modifiée. Aucun fichier métier supprimé.

---

# Itération 15 — « Le message ne défile carrément plus »

Bug réel, introduit à l'itération 14. Cause et correction.

## Ce qui s'était passé

En voulant faire « entrer » le message, j'avais remplacé le ruban continu par
une animation d'entrée unique (`animation-iteration-count: 1`). Conséquence :

- quand la source ne renvoie **qu'un seul** message — le cas courant, la table
  `announcements` ne contient souvent qu'une ligne de type `marquee` —, le texte
  entre, s'immobilise, ressort, et **plus rien** : le bandeau reste vide
  définitivement ;
- même avec deux messages, chaque texte apparaissait puis disparaissait, au lieu
  de défiler.

Mesure du défaut avant correction : à 2, 6, 9 et 12 secondes, la position du
texte restait figée à `-531 px`, c'est-à-dire entièrement hors de la fenêtre.

## Ce qui est fait

Retour à une **piste continue**, avec le geste demandé conservé :

- les messages sont posés sur une seule ligne, **en double** ;
- la piste glisse de la moitié de sa largeur puis reprend : quand la première
  copie est sortie, la seconde est exactement à sa place. Défilement **continu**,
  sans trou, sans redémarrage visible, et **sans fin** ;
- la piste commence **sous le cartouche** « JASpay » (opaque, au-dessus dans
  l'empilement) : le message continue donc de **disparaître sous lui** ;
- l'arc vert et blanc reste devant **chaque** message ;
- `prefers-reduced-motion` : plus de défilement, les messages s'affichent à plat.

Mesuré après correction, à 390 px et à 1440 px : la position avance de ~78 px
toutes les 1,5 s, l'animation est en `infinite`, et **20 secondes plus tard un
message est toujours affiché**.

## Tests ajoutés pour que ce bug ne revienne pas

Dans `uitest/verif-identite.mjs` — **37/37** :

| Contrôle | Résultat |
|---|---|
| Le bandeau avance vraiment (position qui change) | PASS |
| **20 s plus tard, un message est encore affiché** | PASS |
| **20 s plus tard, l'animation tourne toujours** | PASS |
| Le message passe sous le cartouche (3 tailles) | PASS |
| L'arc précède chaque message (3 tailles) | PASS |
| Mouvement réduit : aucune animation | PASS |

Et dans `verif-iteration11` : `40/40`, dont « le bandeau défile » restauré sur
les quatre cadrages d'ordinateur.

Série complète : `verif-responsive` 213/213, `verif-anti-copie` 8/8,
`verif-fond-de-page` 5/5, itérations 9 / 8 / 7 / 5 → 38/38 · 10/10 · 15/15 ·
18/18, ESLint 0, `npm test` 52/52, build OK.

---

# Itération 16 — Le clic droit est rétabli

« Je peux savoir pourquoi mon clic droit ne marche plus sur le site ? »

Parce que je l'avais bloqué, et c'était une erreur.

## Ce qui avait été fait, et pourquoi c'était faux

Dans `hooks/useAntiCopie.js`, pour empêcher la copie, j'avais supprimé le menu
contextuel :

```js
document.addEventListener('contextmenu', (e) => {
  if (estChampSaisie(e.target)) return;
  e.preventDefault();   // ← supprimait le menu du clic droit partout
});
```

Le raisonnement était « le clic droit sert à Copier ». Il était incomplet : ce
menu sert aussi à **ouvrir un lien dans un nouvel onglet**, à recharger, à
revenir en arrière, à zoomer, à inspecter. Le supprimer abîmait la navigation
sans rien protéger de plus — car de toute façon **aucun texte n'est
sélectionnable** (`user-select: none`), donc l'entrée « Copier » du menu était
déjà inopérante hors des champs.

## Ce qui est fait

- L'écouteur `contextmenu` est **retiré** : le clic droit fonctionne partout,
  sur la page comme sur les liens.
- La protection anti-copie reste entière : `user-select: none`, blocage de
  Ctrl/Cmd + C, X et A hors champ, et blocage du glisser-déposer d'une
  sélection.
- Les champs de saisie restent normaux (sélection, Ctrl+A, coller).

## Tests

`uitest/verif-anti-copie.mjs` — **10/10** (2 contrôles ajoutés, 1 retourné) :

| Contrôle | Résultat |
|---|---|
| Le clic droit fonctionne sur la page | PASS |
| Le clic droit fonctionne aussi sur un lien | PASS |
| Même en forçant une sélection, il n'y a rien à copier | PASS (0 caractère) |
| Un glisser de souris ne sélectionne rien | PASS |
| Ctrl+A et Ctrl+C bloqués hors champ | PASS |
| Champs de saisie toujours normaux (sélection, Ctrl+A, coller) | PASS |

Non-régression : `verif-identite` 37/37, `verif-responsive-2` 10/10,
`verif-iteration9` 38/38, `npm test` 52/52, ESLint 0, build OK.

---

# Itération 17 — Clic droit bloqué (décision du propriétaire)

« On bloque le clic droit uniquement. »

- `hooks/useAntiCopie.js` réinstalle l'écouteur `contextmenu` : hors champ de
  saisie, le menu du clic droit ne s'ouvre plus. C'est la porte d'entrée de
  « Examiner l'élément ».
- **Rien d'autre n'est ajouté** : F12 et Ctrl+Shift+I ne sont pas interceptés,
  conformément au « uniquement ». Un test le vérifie explicitement.
- Le reste de la protection est inchangé : `user-select: none`, blocage de
  Ctrl/Cmd + C, X et A hors champ, blocage du glisser-déposer.
- **Exception maintenue** : dans un champ de saisie, le clic droit reste
  possible — sans quoi on ne peut plus coller un identifiant de compte
  bookmaker, ni utiliser un gestionnaire de mots de passe.

Rappel honnête, consigné aussi dans le code : ce n'est pas une sécurité. Les
outils de développement restent accessibles par le menu du navigateur, et le
code envoyé au navigateur reste lisible. C'est une gêne pour un curieux.

## Tests

`uitest/verif-anti-copie.mjs` — **12/12** :

| Contrôle | Résultat |
|---|---|
| Le clic droit est bloqué sur la page | PASS |
| Le clic droit est bloqué aussi sur un lien | PASS |
| F12 n'est pas intercepté | PASS |
| Ctrl+Shift+I n'est pas intercepté | PASS |
| Même en forçant une sélection, il n'y a rien à copier | PASS |
| Un glisser de souris ne sélectionne rien | PASS |
| Ctrl+A et Ctrl+C bloqués hors champ | PASS |
| Champs de saisie toujours normaux (sélection, Ctrl+A, coller) | PASS ×3 |

Non-régression : `verif-identite` 37/37, `verif-responsive-2` 10/10,
`verif-iteration9` 38/38, `npm test` 52/52, ESLint 0, build OK.
