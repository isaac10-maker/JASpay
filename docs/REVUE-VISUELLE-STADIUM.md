# Revue visuelle — JASpay Stadium Experience (phase 1)

**Branche :** `feature/stadium-experience-prototype` — commit `0ef43b5`
**État :** aucun commit, aucun push, aucun déploiement depuis cette revue.
**Serveur :** `npx vite --port 5300 --host 0.0.0.0` → `http://127.0.0.1:5300/stadium-lab`

Toutes les captures proviennent du **prototype réel**, servi par Vite depuis le
dépôt, sur la branche ci-dessus. Aucune n'est une maquette ni une
recomposition. Script utilisé, versionné : `/home/user/uitest/revue-visuelle.mjs`.

---

## 1. Les captures demandées

| N° | Écran | Fichier (pleine résolution) | Aperçu léger |
|---|---|---|---|
| 1 | Desktop 1440 — scène initiale, ballon sur Accueil | `docs/revue-stadium/1-desktop-1440-accueil.png` | `…-apercu.webp` |
| 2 | Desktop 1440 — ballon arrivé sur Dépôt | `docs/revue-stadium/2-desktop-1440-depot.png` | `…-apercu.webp` |
| 3 | Desktop 1440 — ballon arrivé sur Retrait | `docs/revue-stadium/3-desktop-1440-retrait.png` | `…-apercu.webp` |
| 4 | Desktop 1440 — ballon arrivé sur Transactions | `docs/revue-stadium/4-desktop-1440-transactions.png` | `…-apercu.webp` |
| 5 | Mobile 375 — scène initiale | `docs/revue-stadium/5-mobile-375-accueil.png` | `…-apercu.webp` |
| 6 | Mobile 375 — Dépôt sélectionné | `docs/revue-stadium/6-mobile-375-depot.png` | `…-apercu.webp` |
| 7 | Tablette 768 — scène initiale | `docs/revue-stadium/7-tablette-768-accueil.png` | `…-apercu.webp` |

**Vidéo (au moins deux déplacements complets) :**
`docs/revue-stadium/demonstration-stadium.webm` — 3,5 Mo, 1200 × 760.
Elle montre Accueil → Dépôt → Retrait → retour Accueil, soit **trois trajets
complets** avec la poursuite de caméra et l'ouverture du panneau.

Deux captures supplémentaires, non demandées mais utiles à la décision :
`8-desktop-1920-accueil.png` (contrôle de netteté en grand écran) et
`9-desktop-1440-sans-animation.png` (rendu en `prefers-reduced-motion`).

---

## 2. Vérifications demandées

### 2.1 Le `h1` est-il accessible aux lecteurs d'écran ?

**Oui.** Vérifié dans le navigateur, pas supposé :

- un seul `<h1>` dans le document, texte : **« Bienvenue sur JASpay — Stadium Experience »** ;
- il est réduit à **1 × 1 px** par la technique du texte masqué, mais reste
  `display: block` et `visibility: visible` → il **demeure dans l'arbre
  d'accessibilité** (un `display: none` ou un `visibility: hidden` l'en aurait
  retiré, c'est la différence entre « masqué visuellement » et « inaccessible ») ;
- un nœud `heading` est bien exposé dans l'instantané d'accessibilité.

C'est le bon compromis : le titre visible est celui du décor, mais un lecteur
d'écran annonce « Bienvenue sur JASpay » en titre de niveau 1 dès l'arrivée.

### 2.2 Netteté du décor à 1440 et 1920 px

| Largeur | Décor naturel | Taille affichée | Facteur | Verdict |
|---|---|---|---|---|
| 1440 | 1672 × 764 | 1472 × 672 | **1,14×** | net, aucun agrandissement |
| 1920 | 1672 × 764 | 1920 × 877 | **0,87×** | agrandi de 15 % |

À 1440 px la source a plus de pixels que l'écran n'en affiche : c'est net.
À 1920 px l'image est agrandie de 15 % — c'est visible sur les gradins et les
rampes de projecteurs, mais **pas sur les plateformes ni les libellés** (qui
sont des éléments HTML, donc nets à n'importe quelle taille). Limite assumée et
déjà documentée : un export 2560 px réglerait ce point (≈ 700 Ko en WebP).

### 2.3 La navigation fonctionne-t-elle sans animation ?

**Oui**, et c'est mesuré : en `prefers-reduced-motion: reduce`, les cinq
destinations répondent en **42 à 49 ms** chacune, le panneau correspondant
s'ouvre à chaque fois, sans erreur. Aucun trajet, aucun zoom, mais le contenu
est atteignable exactement pareil. Capture : `9-desktop-1440-sans-animation.png`.

### 2.4 Les cinq destinations et leurs correspondances

| Libellé du plot | Route cible | Description annoncée |
|---|---|---|
| Accueil | `/` | Vue d'ensemble du stade |
| Dépôt | `/depot` | Créditer un compte bookmaker |
| Transactions | `/transactions` | Suivre toutes les demandes |
| Retrait | `/retrait` | Récupérer ses gains |
| Mon compte | `/dashboard` | Profil, numéros et sécurité |

Vérifié à l'écran : les cinq plots sont présents, chacun est un `<button>` avec
`aria-label` complet, et `aria-current="page"` suit bien la destination active
(capture 2 : Dépôt ; capture 3 : Retrait ; capture 4 : Transactions).

⚠️ **Une réserve à signaler :** le prototype affiche ces cinq libellés, mais il
ne vérifie pas que ces routes existent réellement dans le routeur de JASpay au
moment de l'intégration. Le bouton « Ouvrir l'écran réel » pointe vers la route
correspondante ; si une route n'existe pas encore, elle tombera sur la page 404
de l'application. C'est à confirmer avant l'intégration — je ne l'ai pas modifié.

### 2.5 Les captures viennent-elles du prototype réel ?

Oui : `revue-visuelle.mjs` ouvre `http://127.0.0.1:5300/stadium-lab`, attend
que le décor soit réellement chargé (`data-pret` sur `.sd-contenu`), effectue
les clics, puis capture. Le script échoue si le décor n'est pas posé — aucune
capture ne peut donc être prise sur une page vide ou sur un autre écran.

---

## 3. Corrections effectuées (une seule, de présentation)

### Défaut : le décor découvrait un vide noir sur les bords en cours de trajet

La caméra décale le décor en sens inverse de la parallaxe. Comme le décor
occupait le cadre **pile** à l'échelle 1 au repos, ce décalage faisait
apparaître une bande noire sur un bord. Mesuré à 1440 px :

| Destination | Vide à gauche | Vide à droite |
|---|---|---|
| Dépôt | 35 px | **66 px** |
| Mon compte | **43 px** | 11 px |

Sur la capture 2, on voyait à gauche la grande affiche du décor agrandie dans le
fond flou, et à droite une bande franche. Sur la capture 4 (Transactions), le
bandeau publicitaire du décor dépassait du cadre à droite.

**Correction** — dans `StadiumScene.jsx`, une fonction `echelleDecor()` calcule
l'échelle minimale du décor à partir du décalage réel de la caméra, au lieu
d'une valeur fixe. Le décor n'est jamais agrandi pour rien (au repos, échelle 1)
et il déborde toujours légèrement quand la caméra bouge.

**Après correction, plus un seul vide** (valeurs mesurées, négatif = débord) :

| Destination | Gauche | Haut | Droite | Bas | Échelle |
|---|---|---|---|---|---|
| repos | 0 | 0 | 0 | 0 | 1,000 |
| Dépôt | −4 | −30 | −105 | −19 | 1,076 |
| Retrait | −25 | −6 | −7 | −9 | 1,022 |
| Transactions | −14 | −5 | −18 | −9 | 1,022 |
| Mon compte | −55 | −22 | −1 | −4 | 1,039 |

C'est la **seule** modification de cette revue. Aucun comportement, aucune
destination, aucune durée n'a changé.

### Ce que je n'ai pas corrigé, volontairement

- **La console affiche 3 avertissements React en mouvement réduit.** Origine :
  `client/src/components/Starfield.jsx` (lignes 53, 54, 67, 68, 81, 82), un
  composant du tableau de bord **antérieur à ce prototype** (dernier commit
  `08bc2b8`, absent de mon commit), qui mélange `animation` et
  `animationDuration` dans le même style. C'est un avertissement, pas une
  erreur : rien ne casse. Le corriger sortirait du périmètre que vous avez fixé
  (« ne pas modifier les fonctionnalités existantes », « ne pas remplacer le
  tableau de bord »). **Dites-moi si vous voulez que je le corrige à part** :
  c'est deux lignes et sans risque.
- La bande noire au-dessus de la scène à 1440 × 900 (96 px) est le fond de page,
  pas un défaut de cadrage : le décor garde son rapport pour que les plateformes
  restent alignées avec les plots HTML.

---

## 4. Tests relancés après la correction

| Test | Résultat |
|---|---|
| `npm run lint` | **0 erreur** |
| `npm test` (suite existante) | **52 pass / 0 fail** |
| `npm run build` | **OK**, `index-B0V67vM1.js` 614,88 Ko (gzip 164,80 Ko) |
| Assets stadium dans `dist/` | **0** — le prototype n'entre pas en production |
| `verif-stadium.mjs` (Playwright) | **31 PASS / 0 FAIL** |
| `chevauchement.mjs` (ballon vs libellés) | **15/15** positions conformes |
| `revue-visuelle.mjs` | **17 PASS / 1 FAIL** (le FAIL = les 3 avertissements Starfield ci-dessus) |

---

## 5. Ce que la scène donne, honnêtement

**Ce qui marche** — l'arrivée sur Dépôt et sur Retrait se lit très bien : le
ballon s'arrête devant la plateforme, la caméra a suivi, le plot s'allume et le
panneau s'ouvre. La profondeur du terrain est convaincante, et le fait que les
libellés soient de vrais boutons change tout par rapport à une maquette.

**Ce qui se discute** — sur Transactions et Retrait, le ballon s'arrête
**derrière la plateforme** (il remonte vers le fond du terrain) : c'est
géométriquement juste puisqu'il roule vers l'arrière, mais il chevauche alors le
haut du plot. C'est un effet de profondeur voulu, pas un bug — à valider à l'œil
sur la vidéo.

**Sur mobile** — la composition portrait est propre et les cinq destinations
restent lisibles, mais la feuille de contenu occupe le tiers bas et masque une
partie du terrain quand elle est ouverte. C'est un choix assumé : elle se ferme
d'un bouton.

---

## 6. Comment regarder

1. Lancer : `cd JASpay/client && npx vite --port 5300 --host 0.0.0.0`
2. Ouvrir `http://localhost:5300/stadium-lab`
3. Cliquer les plots, ou utiliser la barre du bas au clavier (`Tab` puis `Entrée`).
4. Lire la vidéo : `docs/revue-stadium/demonstration-stadium.webm`
   (lisible dans un navigateur, ou `mpv`/`vlc`).

Les aperçus `*-apercu.webp` sont là pour être regardés vite ou envoyés par
message ; les `.png` sont les captures de référence, pleine résolution.
