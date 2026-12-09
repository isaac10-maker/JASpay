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

  // Les extrémités du chemin sont les positions du ballon : on les retire,
  // ce sont `depart` et `arrivee` qui font foi (position réelle du ballon).
  const interieurs = propres.slice(1, -1);
  // --- Le VENTRE de la courbe -------------------------------------------
  // Le planificateur donne le chemin LE PLUS COURT : souvent une quasi-
  // droite. Or on veut un ROULÉ, c'est-à-dire un geste courbe. On pousse donc
  // le milieu du trajet perpendiculairement, vers l'espace libre, et seulement
  // si la zone visée est dégagée. La courbe reste donc toujours sûre.
  const avecVentre = ajouterVentre(grille, a, b, interieurs);

  // Derniere etape, indispensable : une spline cubique traversant des points
  // presque confondus OSCILLE (mesure : le trajet sortait a x=16 alors que
  // les points de passage etaient tous entre 25 et 40). On ne garde donc que
  // les points qui apportent reellement une inflexion.
  const epures = epurerPoints(a, avecVentre, b);

  // Prudence : l'epuration peut retirer un detour qui evitait un plot (mesure :
  // "accueil > transactions" en portrait se remettait a traverser "Accueil").
  // On ne garde donc la version epuree QUE si elle reste propre.
  const candidate = epures.length ? epures : avecVentre;
  const sure = traversePlateforme(construireRoute(a, b, candidate), de, vers, portrait)
    ? avecVentre
    : candidate;

  cacheChemins.set(cle, sure);
  return sure;
}

/**
 * Retire les points de passage inutiles.
 *
 * Un point est supprimé s'il est très proche de son voisin (moins de 3 % de la
 * scène) ou s'il s'écarte de moins de 1,8 % de la droite formée par ses deux
 * voisins — autrement dit s'il n'infléchit pas le trajet. C'est ce qui empêche
 * la spline d'osciller entre des points quasi alignés.
 */
function epurerPoints(a, points, b) {
  let liste = [...points];
  let change = true;
  const TROP_PROCHE = 3;
  const TROP_ALIGNE = 1.8;
  while (change) {
    change = false;
    const suite = [a, ...liste, b];
    for (let i = 1; i < suite.length - 1; i += 1) {
      const p = suite[i - 1];
      const c = suite[i];
      const n = suite[i + 1];
      const proche = Math.hypot(c.x - p.x, c.y - p.y) < TROP_PROCHE || Math.hypot(n.x - c.x, n.y - c.y) < TROP_PROCHE;
      // distance du point a la droite p→n
      const dx = n.x - p.x;
      const dy = n.y - p.y;
      const longueur = Math.hypot(dx, dy) || 1;
      const ecart = Math.abs((c.x - p.x) * dy - (c.y - p.y) * dx) / longueur;
      if (proche || ecart < TROP_ALIGNE) {
        liste = liste.filter((_, k) => k !== i - 1);
        change = true;
        break;
      }
    }
  }
  return liste;
}

/**
 * Donne du galbe au trajet.
 *
 * On cherche le milieu du chemin, on le décale perpendiculairement de la
 * direction générale, d'une amplitude proportionnelle à l'espace disponible.
 * Les deux sens sont essayés : on garde celui qui reste dans une zone libre.
 * Si aucun ne convient, on ne fait rien — un trajet droit vaut mieux qu'un
 * trajet qui frôle un plot.
 */
function ajouterVentre(grille, a, b, points) {
  const chemin = [a, ...points, b];
  // longueur et direction generale
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 12) return points;           // trop court pour galber

  // perpendiculaire unitaire (en % de la scene, y etant plus « court »)
  const nx = -dy / dist;
  const ny = dx / dist;
  const amplitude = Math.min(9, Math.max(3.5, dist * 0.16));

  // milieu du chemin (par abscisse curviligne)
  let total = 0;
  for (let i = 1; i < chemin.length; i += 1) total += Math.hypot(chemin[i].x - chemin[i - 1].x, chemin[i].y - chemin[i - 1].y);
  let vise = total / 2;
  let milieu = chemin[0];
  for (let i = 1; i < chemin.length; i += 1) {
    const seg = Math.hypot(chemin[i].x - chemin[i - 1].x, chemin[i].y - chemin[i - 1].y);
    if (vise <= seg) {
      const t = seg ? vise / seg : 0;
      milieu = {
        x: chemin[i - 1].x + (chemin[i].x - chemin[i - 1].x) * t,
        y: chemin[i - 1].y + (chemin[i].y - chemin[i - 1].y) * t,
      };
      break;
    }
    vise -= seg;
  }

  // les deux sens, du plus ample au plus discret
  for (const sens of [1, -1]) {
    for (const k of [1, 0.7, 0.45]) {
      const c = {
        x: milieu.x + nx * amplitude * sens * k,
        y: milieu.y + ny * amplitude * sens * k,
      };
      if (c.x < 3 || c.x > 97 || c.y < 34 || c.y > 96) continue;
      if (grille[versIndice(c)]) continue;
      if (!ligneLibre(grille, a, c) || !ligneLibre(grille, c, b)) continue;
      // Le ventre s'insère AU MILIEU de la liste des passages : ajouté à la
      // fin, il aurait placé le galbe juste avant l'arrivée, produisant un
      // crochet au lieu d'une courbe (constaté au tracé).
      const milieuListe = Math.floor(points.length / 2);
      const liste = [...points];
      liste.splice(milieuListe, 0, c);
      return liste;
    }
  }
  return points;
}

/* =========================================================================
 * LA COURBE
 * =========================================================================
 * Le propriétaire l'a demandé trois fois : « il faut que la balle suive une
 * COURBE », pas une suite de segments. Une polyligne, même à angles adoucis,
 * garde des cassures visibles ; c'est ce qui donnait l'impression que le
 * ballon « glissait » d'un plot à l'autre.
 *
 * On construit donc une SPLINE CUBIQUE NATURELLE qui passe par tous les points
 * de passage. Deux propriétés comptent :
 *   - elle passe EXACTEMENT par les points (contrairement à une Bézier, qui
 *     n'est attirée que par ses points de contrôle) : les couloirs calculés
 *     sont donc respectés à la lettre ;
 *   - sa courbure est continue : aucun changement brusque de direction, le
 *     roulé se lit comme un seul geste.
 *
 * La courbe est ensuite échantillonnée et ré-indexée par ABSCISSE
 * CURVILIGNE. Le ballon avance donc à vitesse régulière le long du tracé,
 * qu'il y ait des virages serrés ou non — sans cela, il accélérerait dans les
 * lignes droites et ramperait dans les courbes.
 * ========================================================================= */

/**
 * Spline cubique naturelle : renvoie les dérivées secondes (algorithme de
 * Thomas, système tridiagonal). `t` est l'abscisse paramétrique (0,1,2…).
 */
function deriveesSecondes(points) {
  const n = points.length;
  if (n < 3) return points.map(() => ({ x: 0, y: 0 }));

  const resoudre = (valeurs) => {
    const u = new Array(n).fill(0);
    const y = new Array(n).fill(0);
    y[0] = 0;
    u[0] = 0;
    for (let i = 1; i < n - 1; i += 1) {
      const sig = 0.5;
      const p = sig * y[i - 1] + 2;
      y[i] = (sig - 1) / p;
      u[i] = (6 * (valeurs[i + 1] - 2 * valeurs[i] + valeurs[i - 1]) - sig * u[i - 1]) / p;
    }
    const sortie = new Array(n).fill(0);
    for (let i = n - 2; i >= 0; i -= 1) {
      sortie[i] = y[i] * sortie[i + 1] + u[i];
    }
    return sortie;
  };

  const dx = resoudre(points.map((p) => p.x));
  const dy = resoudre(points.map((p) => p.y));
  return points.map((_, i) => ({ x: dx[i], y: dy[i] }));
}

/** Échantillonne la spline sur `pas` points par segment. */
function echantillonnerSpline(points, pas = 26) {
  if (points.length < 2) return [...points];
  const d2 = deriveesSecondes(points);
  const sortie = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    const n = pas;
    for (let k = 0; k < n; k += 1) {
      const t = k / n;
      const t2 = t * t;
      const t3 = t2 * t;
      const h00 = 2 * t3 - 3 * t2 + 1;
      const h10 = t3 - 2 * t2 + t;
      const h01 = -2 * t3 + 3 * t2;
      const h11 = t3 - t2;
      sortie.push({
        x: h00 * a.x + h10 * d2[i].x + h01 * b.x + h11 * d2[i + 1].x,
        y: h00 * a.y + h10 * d2[i].y + h01 * b.y + h11 * d2[i + 1].y,
      });
    }
  }
  sortie.push(points[points.length - 1]);
  return sortie;
}

/** Longueurs cumulées le long de la polyligne. */
function cumulLongueurs(points) {
  const longueurs = new Float64Array(points.length);
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    total += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    longueurs[i] = total;
  }
  return { longueurs, total: total || 1e-6 };
}

/**
 * Construit la route : la spline qui relie départ → passages → arrivée.
 * `lisser: false` n'est utilisé qu'en dernier recours (voir `route`).
 */
export function construireRoute(depart, arrivee, passages = [], { lisser = true } = {}) {
  const points = lisser
    ? echantillonnerSpline([depart, ...passages, arrivee])
    : [depart, ...passages, arrivee];
  const { longueurs, total } = cumulLongueurs(points);
  return { points, longueurs, longueur: total };
}

/**
 * Position sur la route à la progression `t` (0 → 1).
 * `t` est adouci (démarrage et arrêt progressifs), puis converti en DISTANCE.
 */
export function positionSurRoute(route, t, adoucir = easeInOutCubic) {
  const { points, longueurs, longueur } = route;
  if (points.length === 0) return { x: 0, y: 0 };
  if (points.length === 1) return points[0];

  const vise = adoucir(clamp(t, 0, 1)) * longueur;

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

/** Direction du déplacement à `t` (unitaire). Sert à l'orientation du ballon. */
export function directionSurRoute(route, t, adoucir = easeInOutCubic) {
  const a = positionSurRoute(route, Math.max(0, t - 0.01), adoucir);
  const b = positionSurRoute(route, Math.min(1, t + 0.01), adoucir);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const n = Math.hypot(dx, dy) || 1;
  return { dx: dx / n, dy: dy / n };
}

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

/**
 * Vrai si le tracé entre dans une plateforme.
 *
 * Les plateformes de DÉPART et d'ARRIVÉE sont incluses dans le contrôle : le
 * ballon est adossé à celle de départ, et une spline peut bomber vers elle en
 * quittant sa position. On tolère simplement qu'il en soit très près (moins
 * de 1,2 % à l'intérieur), puisqu'il y est collé au repos.
 */
function traversePlateforme(trace, de, vers, portrait) {
  const surfaces = plateformes(portrait);
  for (let i = 0; i <= 160; i += 1) {
    const t = i / 160;
    const p = positionSurRoute(trace, t, (x) => x); // sans adoucissement
    for (const [id, s] of Object.entries(surfaces)) {
      // Le ballon est ADOSSÉ à la plateforme de départ, et il vient s'arrêter
      // juste devant celle d'arrivée : aux tout premiers et tout derniers
      // instants, on ne peut donc pas exiger qu'il soit loin d'elles. Partout
      // ailleurs, il ne doit entrer dans aucune plateforme.
      const extremite = (id === de && t < 0.06) || (id === vers && t > 0.94);
      if (extremite) continue;
      const marge = 0.4;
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
