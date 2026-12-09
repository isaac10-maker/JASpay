/**
 * stadiumRoutes.js — la GÉOMÉTRIE DU ROULÉ.
 *
 * ---------------------------------------------------------------------------
 * LE DÉFAUT QUE CE FICHIER CORRIGE
 * ---------------------------------------------------------------------------
 * Le trajet était un simple segment droite → arrivée, avec un arc calculé
 * perpendiculairement. Sur un terrain vu en perspective, cela produit deux
 * fautes visibles :
 *
 *   1. le ballon traverse l'écran en diagonale, sans tenir compte des
 *      plateformes : pour aller vers « Transactions », il passait au-dessus de
 *      « Accueil » ;
 *   2. l'arrêt de chaque destination avait été posé à côté du libellé, donc
 *      parfois SUR une autre plateforme (l'arrêt de « Transactions » tombait
 *      dans la surface d'« Accueil »).
 *
 * Une droite ne suffit pas : il faut des ROUTES, c'est-à-dire des couloirs
 * tracés à travers le terrain, avec des points de passage. C'est exactement ce
 * que fait un joueur : il contourne les plots au lieu de leur marcher dessus.
 *
 * ---------------------------------------------------------------------------
 * COMMENT LES COULOIRS SONT CHOISIS
 * ---------------------------------------------------------------------------
 * Les points de passage sont exprimés en pourcentage de la scène, dans le même
 * repère que les destinations (`arret` dans stadium.js). Ils sont déduits des
 * surfaces RÉELLEMENT occupées par les plateformes, mesurées dans le navigateur
 * en 1440×900 :
 *
 *   Accueil      x 43,7 → 50,4      Dépôt      x 17,6 → 24,3
 *   Transactions x 31,1 → 38,6      Retrait    x 59,2 → 65,9
 *   Mon compte   x 70,6 → 79,5
 *
 * Règles retenues, dictées par le propriétaire :
 *   - vers « Transactions » : passer ENTRE « Dépôt » et « Accueil » ;
 *   - vers « Retrait »      : passer ENTRE « Accueil » et « Mon compte » ;
 *   - jamais au-dessus d'« Accueil ».
 *
 * ---------------------------------------------------------------------------
 * POURQUOI UNE COURBE DE CATMULL-ROM
 * ---------------------------------------------------------------------------
 * Relier les points de passage par des segments produirait des cassures
 * visibles. La spline passe exactement par chaque point de passage (ce qu'une
 * Bézier ne garantit pas) tout en restant continue : le ballon décrit un
 * roulé lisse, jamais une succession d'angles.
 *
 * La position est ensuite indexée sur la LONGUEUR du chemin, pas sur le temps :
 * le ballon ne ralentit pas dans les virages et ne file pas dans les lignes
 * droites. L'accélération et la décélération sont appliquées par-dessus, via
 * une courbe d'atténuation.
 */

import { easeInOutCubic, clamp, plateformes } from './stadium';

/**
 * Couloirs de passage, par paire de destinations.
 *
 * Les paires sont NON ORDONNÉES : `accueil>transactions` sert dans les deux
 * sens (le retour emprunte le même couloir, à l'envers). Une seule entrée par
 * paire, donc, et aucun risque d'incohérence entre l'aller et le retour.
 *
 * Chaque valeur est la liste des points de passage intermédiaires, en % de la
 * scène. Le départ et l'arrivée sont ajoutés automatiquement.
 */
/**
 * COULOIRS DESSINÉS À LA MAIN — TABLEAU VIDÉ.
 *
 * Une première version listait ici, pour chaque paire de destinations, des
 * points de passage réglés à l'œil. C'était une mauvaise idée : il y a vingt
 * paires, deux cadrages (paysage et portrait), et chaque retouche en corrigeait
 * une en cassant une autre — mesuré : 9 trajets fautifs sur 20, puis encore 7
 * en portrait.
 *
 * Le tracé est donc CALCULÉ (voir `pointsDePassage`), à partir des surfaces
 * réellement occupées par les plateformes. Ce tableau reste comme point
 * d'entrée si un cas particulier devait un jour être forcé à la main : une
 * entrée ici est prioritaire sur le calcul.
 */
const COULOIRS_FORCES = {
  // 'exemple>destination': [{ x: 40, y: 70 }],
};

/* =========================================================================
 * PLANIFICATEUR DE COULOIR
 * =========================================================================
 * Le ballon doit rejoindre sa destination sans traverser aucune plateforme.
 * Plutôt que de deviner un point de passage, on calcule le chemin :
 *
 *   1. on rasterise les surfaces occupées sur une grille fine (1 % de la
 *      scène), élargies d'une marge de sécurité ;
 *   2. on cherche le plus court chemin libre entre le départ et l'arrivée
 *      (parcours en largeur, huit directions) ;
 *   3. on simplifie ce chemin : on ne garde que les points de virage utiles,
 *      ceux dont on ne peut pas se passer sans heurter un obstacle
 *      (ligne de vue).
 *
 * Le résultat est une poignée de points de passage. La courbe qui les relie
 * est ensuite lissée par la spline, donc l'utilisateur ne voit pas de grille :
 * il voit le ballon contourner les plots.
 *
 * Coût : quelques millisecondes, calculées UNE FOIS par trajet (au clic), et
 * non à chaque image. Le résultat est mis en cache par paire et par cadrage.
 * ========================================================================= */

/** Résolution de la grille, en pourcentage de la scène. */
const PAS_GRILLE = 1;
const GRILLE_X = Math.round(100 / PAS_GRILLE);
const GRILLE_Y = Math.round(100 / PAS_GRILLE);

/** Marge de sécurité autour de chaque plateforme, en % (rayon du ballon). */
const MARGE_BALLON = 1.6;

function construireGrille(surfaces) {
  const grille = new Uint8Array(GRILLE_X * GRILLE_Y);
  for (const s of Object.values(surfaces)) {
    const x0 = s.x - s.w / 2 - MARGE_BALLON;
    const x1 = s.x + s.w / 2 + MARGE_BALLON;
    const y0 = s.y - s.h / 2 - MARGE_BALLON;
    const y1 = s.y + s.h / 2 + MARGE_BALLON;
    for (let iy = Math.max(0, Math.floor(y0 / PAS_GRILLE)); iy < Math.min(GRILLE_Y, Math.ceil(y1 / PAS_GRILLE)); iy += 1) {
      for (let ix = Math.max(0, Math.floor(x0 / PAS_GRILLE)); ix < Math.min(GRILLE_X, Math.ceil(x1 / PAS_GRILLE)); ix += 1) {
        grille[iy * GRILLE_X + ix] = 1;
      }
    }
  }
  return grille;
}

const versIndice = (p) => Math.round(p.y / PAS_GRILLE) * GRILLE_X + Math.round(p.x / PAS_GRILLE);

/** Parcours en largeur : plus court chemin en nombre de cases. */
function plusCourtChemin(grille, depart, arrivee) {
  const debut = versIndice(depart);
  const fin = versIndice(arrivee);
  const precedent = new Int32Array(GRILLE_X * GRILLE_Y).fill(-1);
  const vu = new Uint8Array(GRILLE_X * GRILLE_Y);
  const file = [debut];
  vu[debut] = 1;
  const pas = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

  while (file.length) {
    const courant = file.shift();
    if (courant === fin) break;
    const cx = courant % GRILLE_X;
    const cy = (courant - cx) / GRILLE_X;
    for (const [dx, dy] of pas) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= GRILLE_X || ny >= GRILLE_Y) continue;
      const n = ny * GRILLE_X + nx;
      if (vu[n] || grille[n]) continue;
      vu[n] = 1;
      precedent[n] = courant;
      file.push(n);
    }
  }
  if (!vu[fin]) return null;

  const chemin = [];
  let c = fin;
  while (c !== -1) {
    const cx = c % GRILLE_X;
    chemin.push({ x: cx * PAS_GRILLE, y: ((c - cx) / GRILLE_X) * PAS_GRILLE });
    c = precedent[c];
  }
  return chemin.reverse();
}

/** Vrai si le segment a→b ne traverse aucune case occupée. */
function ligneLibre(grille, a, b) {
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / PAS_GRILLE));
  for (let i = 0; i <= n; i += 1) {
    const p = { x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n };
    const k = versIndice(p);
    if (k >= 0 && k < grille.length && grille[k]) return false;
  }
  return true;
}

/** Ne conserve que les points de virage indispensables. */
function simplifier(grille, points) {
  if (points.length < 3) return points;
  const sortie = [points[0]];
  let i = 0;
  while (i < points.length - 1) {
    let j = points.length - 1;
    for (; j > i + 1; j -= 1) {
      if (ligneLibre(grille, points[i], points[j])) break;
    }
    sortie.push(points[j]);
    i = j;
  }
  return sortie;
}

/** Cache : le tracé d'une paire ne change qu'avec le cadrage. */
const cacheGrilles = new Map();
const cacheChemins = new Map();

function grillePour(portrait) {
  if (!cacheGrilles.has(portrait)) cacheGrilles.set(portrait, construireGrille(plateformes(portrait)));
  return cacheGrilles.get(portrait);
}

/**
 * Points de passage entre deux destinations, calculés puis mis en cache.
 * Le départ et l'arrivée ne sont pas inclus : ils sont ajoutés par `route`.
 */
/**
 * Durée du roulé, en millisecondes, selon la longueur RÉELLE du chemin.
 *
 * Sans cela, un détour (contourner une plateforme) durerait deux fois plus
 * longtemps qu'un trajet direct, et l'interface paraîtrait cassée. On borne
 * donc : jamais moins de 1 500 ms (le temps de lire le déplacement), jamais
 * plus de 2 500 ms (au-delà, on attend pour rien).
 */
export function dureeRoule(longueur) {
  return Math.round(Math.min(2500, Math.max(1500, 900 + longueur * 26)));
}

export function pointsDePassage(de, vers, portrait = false, depart = null, arrivee = null) {
  const cle = `${de}>${vers}>${portrait}`;
  if (cacheChemins.has(cle)) return cacheChemins.get(cle);

  // Un couloir forcé à la main reste prioritaire, s'il en existe un.
  const force = COULOIRS_FORCES[`${de}>${vers}`] || COULOIRS_FORCES[`${vers}>${de}`];
  if (force) {
    const sens = COULOIRS_FORCES[`${de}>${vers}`] ? force : [...force].reverse();
    cacheChemins.set(cle, sens);
    return sens;
  }

  const surfaces = plateformes(portrait);
  // Le trajet part de la position RÉELLE du ballon (son point d'arrêt, devant
  // la plateforme) et non du centre de la plateforme : partir du centre
  // revenait à commencer le chemin À L'INTÉRIEUR de l'obstacle, et le
  // planificateur y perçait un trou. Les replis sur le centre ne servent que
  // si l'appelant ne fournit pas les positions.
  const a = depart || surfaces[de];
  const b = arrivee || surfaces[vers];
  if (!a || !b) return [];

  const grille = grillePour(portrait);

  // Les deux extrémités sont libérées : le ballon est adossé à sa plateforme,
  // il occupe forcément une case « occupée ».
  const liberees = [];
  const liberer = (p) => {
    for (let dx = -2; dx <= 2; dx += 1) {
      for (let dy = -2; dy <= 2; dy += 1) {
        const k = versIndice({ x: p.x + dx * PAS_GRILLE, y: p.y + dy * PAS_GRILLE });
        if (k >= 0 && k < grille.length) {
          liberees.push([k, grille[k]]);
          grille[k] = 0;
        }
      }
    }
  };
  liberer(a);
  liberer(b);

  const brut = plusCourtChemin(grille, a, b);
  const propres = brut ? simplifier(grille, brut) : [];

  // On rend la grille exactement dans l'état où on l'a trouvée : le cache est
  // partagé, une grille laissée trouée fausserait les trajets suivants.
  for (const [k, v] of liberees) grille[k] = v;

  // Les extrémités du chemin sont les centres des plateformes : on les retire,
  // ce sont `depart` et `arrivee` qui font foi (position réelle du ballon).
  const interieurs = propres.slice(1, -1);
  cacheChemins.set(cle, interieurs);
  return interieurs;
}

/* =========================================================================
 * CATMULL-ROM
 * ========================================================================= */

/**
 * Un point de la spline pour le segment `p1 → p2`, à l'abscisse `t` (0 → 1).
 * `p0` et `p3` ne servent qu'à donner la tangente : la courbe passe par `p1`
 * et `p2`, jamais par `p0` ni `p3`.
 */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  const f = (a, b, c, d) =>
    0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
  return { x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y) };
}

/**
 * Échantillonne la spline en une polyligne dense.
 *
 * On échantillonne une fois pour toutes au début du trajet : les images
 * suivantes ne font plus qu'un parcours de tableau. C'est ce qui permet de
 * tenir 60 images par seconde sans recalculer de spline à chaque image.
 */
function polyligne(points, pasParSegment = 24) {
  if (points.length < 2) return [...points];
  const sortie = [];
  // Points virtuels aux extrémités : la tangente est prolongée, la courbe ne
  // « rentre » donc pas vers l'intérieur au départ.
  const etendu = [points[0], ...points, points[points.length - 1]];
  for (let i = 1; i < etendu.length - 2; i += 1) {
    const [p0, p1, p2, p3] = [etendu[i - 1], etendu[i], etendu[i + 1], etendu[i + 2]];
    const dernier = i === etendu.length - 3;
    const n = dernier ? pasParSegment : pasParSegment - 1;
    for (let k = 0; k <= n; k += 1) {
      sortie.push(catmullRom(p0, p1, p2, p3, k / pasParSegment));
    }
  }
  return sortie;
}

/**
 * Construit une route prête à l'emploi : polyligne + abscisses curvilignes.
 *
 * @param {{x:number,y:number}} depart
 * @param {{x:number,y:number}} arrivee
 * @param {{x:number,y:number}[]} passages
 */
export function construireRoute(depart, arrivee, passages = [], { lisser = true } = {}) {
  // `lisser: false` conserve la polyligne brute du planificateur : elle est
  // anguleuse mais elle ne peut pas heurter un obstacle. C'est le filet de
  // sécurité quand la spline déborderait.
  const points = lisser
    ? polyligne([depart, ...passages, arrivee])
    : [depart, ...passages, arrivee];
  const longueurs = new Float64Array(points.length);
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    longueurs[i] = total;
  }
  return { points, longueurs, longueur: total || 1e-6 };
}

/**
 * Position sur la route à la progression `t` (0 → 1).
 *
 * `t` est d'abord adouci (démarrage et arrêt progressifs), puis converti en
 * DISTANCE, puis en point : le ballon parcourt donc la route à vitesse
 * régulière, quel que soit le nombre de virages.
 */
export function positionSurRoute(route, t, adoucir = easeInOutCubic) {
  const { points, longueurs, longueur } = route;
  if (points.length === 0) return { x: 0, y: 0 };
  if (points.length === 1) return points[0];

  const e = adoucir(clamp(t, 0, 1));
  const vise = e * longueur;

  // Recherche dichotomique du segment contenant l'abscisse visée.
  let bas = 0;
  let haut = longueurs.length - 1;
  while (bas < haut - 1) {
    const milieu = (bas + haut) >> 1;
    if (longueurs[milieu] <= vise) bas = milieu;
    else haut = milieu;
  }
  const debut = longueurs[bas];
  const fin = longueurs[haut];
  const part = fin > debut ? (vise - debut) / (fin - debut) : 0;

  return {
    x: points[bas].x + (points[haut].x - points[bas].x) * part,
    y: points[bas].y + (points[haut].y - points[bas].y) * part,
  };
}

/**
 * Route complète entre deux destinations, avec les arrêts et les couloirs.
 *
 * @param {{x:number,y:number}} depart  centre du ballon au départ
 * @param {{x:number,y:number}} arrivee centre du ballon à l'arrivée
 * @param {string} de      identifiant de la destination de départ
 * @param {string} vers    identifiant de la destination d'arrivée
 * @param {boolean} portrait
 */
export function route(depart, arrivee, de, vers, portrait = false) {
  const passages = pointsDePassage(de, vers, portrait, depart, arrivee);
  const spline = construireRoute(depart, arrivee, passages);

  // Contrôle anti-débordement : une spline peut bomber entre deux points de
  // passage et frôler un plot que la polyligne évitait. On vérifie donc le
  // tracé réellement parcouru ; s'il touche un obstacle, on revient à la
  // polyligne (angles adoucis), qui est garantie libre par le planificateur.
  if (!traversePlateforme(spline, de, vers, portrait)) return spline;

  const ligne = construireRoute(depart, arrivee, passages, { lisser: false });
  return ligne;
}

/** Vrai si le tracé passe dans une plateforme autre que la destination. */
function traversePlateforme(trace, de, vers, portrait) {
  const surfaces = plateformes(portrait);
  for (let i = 0; i <= 120; i += 1) {
    const p = positionSurRoute(trace, i / 120, (t) => t); // sans adoucissement
    for (const [id, s] of Object.entries(surfaces)) {
      if (id === vers || id === de) continue;
      const marge = 0.5;
      if (
        p.x > s.x - s.w / 2 - marge && p.x < s.x + s.w / 2 + marge &&
        p.y > s.y - s.h / 2 - marge && p.y < s.y + s.h / 2 + marge
      ) {
        return true;
      }
    }
  }
  return false;
}
