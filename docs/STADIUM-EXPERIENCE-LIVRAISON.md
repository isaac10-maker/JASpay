# JASpay — Phase 1 : Stadium Navigation Experience

**Branche :** `feature/stadium-experience-prototype`
**État :** prototype terminé, **aucun commit, aucun push, aucun déploiement** (revue du propriétaire en attente, comme demandé)
**Date :** 16 novembre 2026

---

## 1. Ce qui a été livré

Une scène de stade nocturne cinématographique, en 2.5D, avec un ballon JASpay
indépendant qui roule vers cinq destinations réparties en profondeur sur le
terrain. La caméra suit le ballon, la plateforme visée s'allume, puis le contenu
de la destination apparaît — **sans rechargement de document**.

Le décor est le PNG fourni par le propriétaire (capture n° 4), retravaillé :
ballon et libellés d'origine effacés pour que le ballon et les textes soient de
vrais éléments HTML, interactifs et accessibles. Le titre « Bienvenue sur
JASpay » de l'image est **conservé** (décision du propriétaire), doublé d'un
`<h1>` masqué aux lecteurs d'écran.

---

## 2. Fichiers créés / modifiés

### Créés — `client/src/features/stadium/`

| Fichier | Lignes | Rôle |
|---|---|---|
| `stadium.js` | 255 | Géométrie mesurée, durées, easings, trajectoire, échelle du ballon |
| `useStadiumCamera.js` | 244 | Hook caméra + `requestAnimationFrame`, `usePortrait`, nettoyage |
| `StadiumExperience.jsx` | 301 | Orchestrateur : verrou d'animation, états, panneau, célébration |
| `StadiumScene.jsx` | 90 | Décor (`<picture>` paysage/portrait), voiles, fond cinéma |
| `StadiumBall.jsx` | 70 | Ballon indépendant : rotation cumulée, ombre au sol, échelle |
| `StadiumDestination.jsx` | 118 | Les cinq plots : icône, libellé, halo, états normal/survol/sélection |
| `StadiumCamera.js` *(via hook)* | — | Ressorti dans `useStadiumCamera.js` |
| `StadiumTransition.jsx` | 53 | Voile de transition + célébration courte |
| `StadiumNavigation.jsx` | 50 | Barre de repli (clavier, `aria-current`, toujours présente) |
| `StadiumLab.jsx` | 17 | Enveloppe de la route laboratoire |
| `stadium.css` | 878 | Tout le style, sous `.sd-racine` (`sd-*`), zéro fuite globale |

### Assets créés — `client/src/assets/images/stadium/`

| Fichier | Dimensions | Poids |
|---|---|---|
| `stadium-decor.webp` | 1672 × 764 | **356,2 Ko** |
| `stadium-decor-portrait.webp` | 550 × 764 | **109,0 Ko** |
| `stadium-ball.webp` | 238 × 238 | **18,7 Ko** |
| `stadium-grass.webp` | 512 × 512 | **27,8 Ko** |
| `stadium-logo.webp` | 1290 × 200 | **47,1 Ko** |
| **Total** | | **≈ 559 Ko** |

Le décor a été reconstruit depuis le PNG source fourni : suppression du ballon
gravé (interpolation du gazon et des lignes du terrain) et des libellés des
plots, conservation du titre. Le portrait est un **recadrage dédié**, pas un
redimensionnement.

### Modifié

- `client/src/App.jsx` — route `/stadium-lab` en `lazy`, **garde `import.meta.env.PROD`** : la route n'existe pas en production. Le tableau de bord n'est pas remplacé.

### Documentation

- `docs/stadium-captures/` — 12 captures réelles (1440 / 768 / 375 × 4 états), la démo vidéo, et le journal de tests. Les captures sont en **WebP** (1,5 Mo au lieu de 11,7 Mo en PNG) : elles documentent, elles n'ont pas besoin d'être des master.

---

## 3. L'expérience, en pratique

1. **État d'attente** — le ballon repose sur son point d'ancrage, à la place exacte où il était gravé dans le PNG d'origine.
2. **Clic sur une destination** — le ballon roule selon une trajectoire courbe (il ne coupe pas en ligne droite), tourne proportionnellement à la distance parcourue, grandit en s'approchant, et s'immobilise en douceur.
3. **Caméra** — translation + zoom légers avec inertie : une poursuite, pas un zoom sur image fixe.
4. **Arrivée** — la plateforme s'illumine, le contenu de la destination se déploie en panneau.
5. **Clics rapides** — toute animation en cours est annulée avant de calculer la suivante : le ballon repart de sa position **réelle**. Jamais d'animation fantôme, jamais de blocage.

**Durée mesurée du trajet complet : 2 354 ms** (cible : 2 à 2,5 s).

---

## 4. Tests

### Suite Playwright/Chromium — `uitest/verif-stadium.mjs`

**31 PASS / 0 FAIL** (journal complet : `docs/stadium-captures/rapport-tests-playwright.txt`)

| Section | Vérifie |
|---|---|
| 1. Structure et a11y | 5 destinations en vrais `<button>`, libellés HTML, `h1`, focus visible, `aria-current` |
| 2. Déplacement | Durée 2 354 ms, ballon qui roule réellement, effet caméra présent |
| 3. Parcours | Les 5 destinations atteintes, destination courante mise à jour |
| 4. Clics rapides | 3 clics en rafale → destination finale correcte, ballon dans le cadre, aucune animation concurrente, 0 erreur console |
| 5. Clavier | Destination atteignable, anneau de focus, `Entrée` déclenche |
| 6. `prefers-reduced-motion` | Ouverture en 80 ms, barre de repli visible, destination changée |
| 7. Mobile 375 px | Décor **portrait** chargé, 5 destinations dans le cadre, cibles ≥ 44 px |
| 8. Tablette 768 px | 5 destinations visibles |

### Suite anti-chevauchement — `uitest/chevauchement.mjs`

**15/15 positions conformes.** Vérifie, à 1440, 768 et 375 px, après chacune des 5 destinations, que le **disque** du ballon ne recouvre aucun libellé visible. Les points d'arrêt ne sont pas estimés à l'œil : ils sont calculés pour être les plus proches de la plateforme sans intersecter un libellé, puis re-mesurés dans le navigateur.

### Tests unitaires — `npm test`

**52 PASS / 0 FAIL** (`src/utils/*.test.mjs`) — le prototype ne casse aucune logique existante.

### Qualité

- `npm run lint` → **0 erreur**
- `npm run build` → **OK**. Bundle `index-B0V67vM1.js` 614,88 Ko (gzip 164,80 Ko), CSS 49,27 Ko (gzip 8,99 Ko).
- **Aucun asset stadium dans `dist/`** : les WebP ne sont référencés que par le composant, lui-même chargé en `lazy` derrière une route dev.

---

## 5. Performances mesurées

| Mesure | Résultat |
|---|---|
| Chargement de `/stadium-lab` (local) | **259 ms**, `loadEventEnd` 254 ms |
| Décor réellement transféré | 356,5 Ko (WebP), 19 Ko pour le ballon |
| Images de l'expérience | 2 au total (décor + ballon) |
| Images par seconde pendant un déplacement | **61 fps** (machine de test : 2 cœurs) |
| Animations | uniquement `transform` et `opacity` — aucun layout animé |
| Boucle permanente | **aucune** : le `requestAnimationFrame` démarre au clic et s'arrête à l'arrivée |
| Nettoyage | `cancelAnimationFrame` au démontage, listeners retirés, timeout de célébration purgé |

**Le mode simplifié s'active réellement sur la machine de test** (2 cœurs,
seuil `hardwareConcurrency ≤ 2`) : le fond cinéma perd son flou plein écran,
mais le déplacement du ballon, la parallaxe et la caméra sont **conservés** —
c'est le cœur de l'expérience, il ne doit jamais disparaître.

---

## 6. Accessibilité et mobile

- Textes en vrais composants HTML : `<button>` par destination, `aria-label` complet (« Dépôt — Créditer un compte bookmaker »), `aria-current="page"` sur la destination active.
- `<h1>` masqué, focus `:focus-visible` à 3 px cyan, navigation clavier complète (Tab + Entrée), barre de repli toujours disponible.
- `prefers-reduced-motion` : aucune animation, panneau ouvert immédiatement.
- **Composition portrait dédiée** (≤ 1023 px en portrait) : cinq positions disposées en trois rangs calculés pour rester disjoints à 375 px, points d'arrêt du ballon recalculés pour ce cadrage, feuille de contenu en surimpression pour ne pas comprimer la scène, cibles tactiles ≥ 44 px.

---

## 7. Ce qui n'est pas fait volontairement

- **Aucun commit, push ou déploiement.** Tout est en working tree sur `feature/stadium-experience-prototype`. `main` et `stabilisation/lot1-5-finances-ui-2026-12-05` sont intacts.
- Aucune donnée financière : pas de solde, pas de montant, pas de transaction. Chaque vue le dit explicitement (« Vue de démonstration ») et la scène porte le badge « PROTOTYPE — DONNÉES FICTIVES ».
- Aucun appel aux Edge Functions, aucune migration, aucun changement de RLS ou d'authentification.

---

## 8. Problèmes résiduels (honnêtes)

1. **Le décor n'est pas responsive à l'infini.** L'image est un rendu 1672×764 : au-delà de ~1900 px de large, elle commence à s'adoucir. Un export 2560 px réglerait ça (environ 700 Ko en WebP qualité 80).
2. **En portrait, la bande basse sous la scène** est comblée par un dégradé qui prolonge la pelouse. C'est propre, mais ce n'est pas de l'image : une vraie composition portrait 9:16 (et non un recadrage) serait meilleure à terme.
3. **La démo vidéo est au format WebM** (`docs/stadium-captures/demonstration-stadium.webm`, 3,5 Mo). `ffmpeg` n'est pas disponible dans cet environnement, donc pas de MP4/GIF converti. C'est aussi le fichier le plus lourd du dépôt : si vous préférez, elle peut rester hors Git et être déposée en pièce jointe.
4. **Pas de Three.js, pas de GSAP.** Le besoin ne l'a pas justifié : CSS transforms + `requestAnimationFrame` suffisent et coûtent 0 Ko de dépendance. Si un jour vous voulez de vraies ombres portées ou une profondeur de champ animée, ce sera le moment d'en reparler.
5. **Le mode simplifié n'a pas été testé sur un vrai téléphone bas de gamme**, seulement simulé par le seuil `hardwareConcurrency`.
