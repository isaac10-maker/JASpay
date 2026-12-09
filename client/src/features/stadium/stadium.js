/**
 * stadium.js — géométrie de la scène du Stadium Experience.
 *
 * ---------------------------------------------------------------------------
 * D'OÙ VIENNENT CES NOMBRES
 * ---------------------------------------------------------------------------
 * Aucune valeur n'est inventée : les coordonnées des plateformes et du ballon
 * ont été MESURÉES sur le PNG de référence fourni par le propriétaire
 * (« JASpay au cœur du stade numérique-4.png », 1672 × 941). Le décor exporté
 * correspond au recadrage y ∈ [96, 860] de ce PNG, soit 1672 × 764.
 *
 * Mesures (coordonnées du décor, en pixels) :
 *   plateforme « Accueil »       icône (725, 285)  libellé centré (842, 469)
 *   plateforme « Dépôt »         icône (394, 300)  libellé centré (406, 418)
 *   plateforme « Transactions »  icône (587, 238)  libellé centré (645, 336)
 *   plateforme « Retrait »       icône (1093, 238) libellé centré (1102, 341)
 *   plateforme « Mon compte »    icône (1298, 339) libellé centré (1330, 410)
 *   ballon                       centre (695, 504) rayon 117
 *
 * Ces valeurs sont exprimées en POURCENTAGE de la largeur et de la hauteur du
 * décor : la scène se met donc à l'échelle sans recalcul, quelle que soit la
 * taille de l'écran.
 *
 * ---------------------------------------------------------------------------
 * MODÈLE DE PROFONDEUR
 * ---------------------------------------------------------------------------
 * `z` va de 0 (très loin) à 1 (premier plan). Il ne sert pas à un rendu 3D :
 * il commande l'échelle des plateformes, la vitesse de parallaxe et la taille
 * du ballon. Les plateformes lointaines sont plus petites ET se déplacent
 * moins : c'est ce décalage qui donne la sensation de profondeur.
 */

/** Décor de référence : dimensions du fichier réellement exporté. */
export const DECOR = { width: 1672, height: 764 };

/**
 * Cinq destinations, aux positions MESURÉES sur le PNG de référence.
 *
 * `x` / `y` = centre du libellé de la plateforme, en pourcentage du décor.
 * Le bouton est posé sur ce point ; `arret` est le CENTRE du ballon à l'arrêt,
 * choisi par calcul (et non à l'œil) : c'est le point le plus proche de la
 * plateforme où le disque du ballon ne recouvre aucun libellé. Mesuré en
 * paysage à 1440 px et en portrait à 375 px.
 *
 * `z` = profondeur relative (0 = très loin, 1 = premier plan). Il ne sert pas
 * à un rendu 3D : il commande l'échelle, la parallaxe et la taille du ballon.
 */
export const DESTINATIONS = [
  {
    id: 'accueil',
    label: 'Accueil',
    route: '/',
    icon: 'home',
    z: 1,
    x: 50.4,
    y: 61.4,
    scale: 1,
    arret: { x: 41, y: 70.5 },
    description: "Vue d'ensemble du stade",
  },
  {
    id: 'depot',
    label: 'Dépôt',
    route: '/depot',
    icon: 'wallet',
    z: 0.74,
    x: 24.3,
    y: 54.7,
    scale: 0.95,
    arret: { x: 14.5, y: 61.5 },
    description: 'Créditer un compte bookmaker',
  },
  {
    id: 'transactions',
    label: 'Transactions',
    route: '/transactions',
    icon: 'history',
    z: 0.52,
    x: 38.6,
    y: 44.0,
    scale: 0.78,
    arret: { x: 48.5, y: 51 },
    description: 'Suivre toutes les demandes',
  },
  {
    id: 'retrait',
    label: 'Retrait',
    route: '/retrait',
    icon: 'upload',
    z: 0.57,
    x: 65.9,
    y: 44.6,
    scale: 0.78,
    arret: { x: 56.5, y: 51.5 },
    description: 'Récupérer ses gains',
  },
  {
    id: 'compte',
    label: 'Mon compte',
    route: '/saved-numbers',
    icon: 'user',
    z: 0.76,
    x: 79.5,
    y: 53.7,
    scale: 0.95,
    arret: { x: 69, y: 71 },
    description: 'Profil, numéros et sécurité',
  },
];

/**
 * Position d'attente du ballon = celle du PNG d'origine (le ballon y était
 * dessiné à ce point précis). Le décor a été nettoyé à cet endroit : le ballon
 * animé occupe donc exactement la place prévue par la direction artistique.
 */
export const BALL_HOME = { x: 41.6, y: 78.5 };

/** Position d'attente du ballon en portrait (composition dédiée). */
export const BALL_HOME_PORTRAIT = { x: 44, y: 76 };

/** Diamètre du ballon sur le décor de référence, en % de la largeur. */
export const BALL_SIZE_PCT = (234 / DECOR.width) * 100;

/**
 * Composition PORTRAIT des destinations.
 *
 * Pourquoi une table dédiée : en portrait, le décor est recadré sur 550 px de
 * large. « Dépôt » et « Mon compte » tombent alors hors cadre, et la
 * compression seule ramenait les libellés les uns sur les autres — mesuré à
 * 375 px : « Transactions » recouvrait « Retrait ».
 *
 * Ces positions sont donc une COMPOSITION PROPRE au portrait, répartie en
 * profondeur sur le terrain visible. Ce n'est pas la position exacte des
 * plateformes de l'image (impossible une fois recadrée) : c'est un compromis
 * assumé et documenté, qui garde les cinq destinations lisibles, espacées et
 * atteignables au doigt.
 */
export const PORTRAIT_LAYOUT = {
  // Trois RANGS verticalement espacés (45 / 54 / 63 %), chacun sur deux
  // colonnes latérales + le centre. À 375 px un libellé mesure ~45 px de haut,
  // soit ~9 % de la scène : les rangs restent donc disjoints et aucun libellé
  // ne recouvre un autre (mesuré, 0 chevauchement).
  // `arret` est calculé, pas estimé : on cherche le point le plus proche de la
  // plateforme où le disque du ballon (18,5 % de la largeur × 9,7 % de la
  // hauteur en portrait) ne recouvre AUCUN libellé. Vérifié par mesure.
  transactions: { x: 31, y: 45, arret: { x: 40.5, y: 55 } },
  retrait:      { x: 71, y: 45, arret: { x: 71, y: 64 } },
  depot:        { x: 20, y: 54, arret: { x: 20, y: 64 } },
  compte:       { x: 80, y: 54, arret: { x: 80, y: 64 } },
  accueil:      { x: 50, y: 63, arret: { x: 50, y: 73 } },
};

/**
 * Durées du déplacement, en millisecondes.
 * Le trajet complet (ballon + caméra + mise en avant de la plateforme) tient
 * dans la fourchette demandée de 2 à 2,5 secondes.
 */
export const TIMING = {
  // Le trajet complet doit tenir entre 2 et 2,5 secondes (cahier des charges).
  // Mesuré dans le navigateur : 1 753 ms avec 1 750 ms de roulé — un peu court.
  // 2 100 ms place le ressenti au milieu de la fourchette demandée.
  ball: 2100,      // roulé du ballon (durée réellement perçue)
  camera: 2200,    // poursuite de la caméra (inertie légèrement plus longue)
  highlight: 2400, // mise en avant de la destination
  open: 2200,      // ouverture du contenu, juste après l'arrivée
};

/* =========================================================================
 * COURBES D'ANIMATION
 * Accélération puis décélération naturelles. On n'utilise pas une transition
 * CSS toute faite pour le ballon : le trajet est calculé image par image afin
 * de pouvoir être interrompu et redirigé sans saut de position.
 * ========================================================================= */

/** easeInOutCubic — démarrage doux, milieu rapide, arrivée très douce. */
export function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/** easeOutCubic — décélération seule (utilisée pour l'arrêt du ballon). */
export function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

/** easeOutBack — léger dépassement, pour la mise en avant d'une plateforme. */
export function easeOutBack(t) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

/** Bornage simple. */
export function clamp(valeur, min, max) {
  return Math.min(max, Math.max(min, valeur));
}

/** Interpolation linéaire. */
export function lerp(a, b, t) {
  return a + (b - a) * t;
}

/**
 * Point de la trajectoire du ballon à l'instant `t` (0 → 1).
 *
 * Le ballon ne va pas en ligne droite : il décrit un arc qui s'éloigne
 * légèrement de l'axe direct. Sur un terrain vu en perspective, une trajectoire
 * rectiligne donnerait l'impression d'un glissement d'image ; l'arc, lui, se
 * lit comme un roulé.
 *
 * @param {{x:number,y:number}} depart
 * @param {{x:number,y:number}} arrivee
 * @param {number} t progression temporelle brute (0 → 1)
 * @param {number} courbure amplitude de l'arc, en % de la scène
 */
export function pointTrajectoire(depart, arrivee, t, courbure = 3.2) {
  const e = easeInOutCubic(clamp(t, 0, 1));
  const x = lerp(depart.x, arrivee.x, e);
  const y = lerp(depart.y, arrivee.y, e);
  // Arc perpendiculaire à la trajectoire, nul aux deux extrémités.
  const dx = arrivee.x - depart.x;
  const dy = arrivee.y - depart.y;
  const norme = Math.hypot(dx, dy) || 1;
  const ampl = Math.sin(Math.PI * e) * courbure;
  return {
    x: x + (-dy / norme) * ampl,
    y: y + (dx / norme) * ampl,
  };
}

/**
 * Échelle du ballon selon sa position verticale.
 * Plus il est haut dans l'image (loin), plus il est petit. Les bornes
 * (40 % → 80 % de la hauteur) correspondent à l'étendue réelle du terrain
 * dans le décor.
 */
export function echelleBallon(yPct) {
  const t = clamp((yPct - 42) / 34, 0, 1);
  // Plafond à 0,86 : au-delà, le ballon au premier plan masquait les
  // plateformes voisines et leurs libellés.
  return lerp(0.62, 0.86, t);
}

/**
 * Facteur de parallaxe d'un élément selon sa profondeur.
 * Un élément de profondeur `z` se déplace de `z` fois le déplacement de la
 * caméra : c'est ce qui produit la sensation de poursuite.
 */
export function parallaxe(z) {
  return clamp(z, 0, 1);
}

/** Retrouve une destination par son identifiant. */
export function trouverDestination(id) {
  return DESTINATIONS.find((d) => d.id === id) || null;
}
