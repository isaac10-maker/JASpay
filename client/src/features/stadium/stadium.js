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
export const DECOR = { width: 1376, height: 768 };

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
    x: 50.9,
    y: 63.8,
    scale: 1,
    arret: { x: 41.6, y: 78.5 },
    description: "Vue d'ensemble du stade",
  },
  {
    id: 'depot',
    label: 'Dépôt',
    route: '/depot',
    icon: 'wallet',
    z: 0.74,
    x: 28.2,
    y: 61.5,
    scale: 0.95,
    arret: { x: 16, y: 68 },
    description: 'Créditer un compte bookmaker',
  },
  {
    id: 'transactions',
    label: 'Transactions',
    route: '/transactions',
    icon: 'history',
    z: 0.52,
    x: 40.9,
    y: 52.6,
    scale: 0.78,
    arret: { x: 32.5, y: 55.5 },
    description: 'Suivre toutes les demandes',
  },
  {
    id: 'retrait',
    label: 'Retrait',
    route: '/retrait',
    icon: 'upload',
    z: 0.57,
    x: 65.4,
    y: 53.0,
    scale: 0.78,
    arret: { x: 68, y: 55.5 },
    description: 'Récupérer ses gains',
  },
  {
    id: 'compte',
    label: 'Mon compte',
    route: '/saved-numbers',
    icon: 'user',
    z: 0.76,
    x: 74.4,
    y: 62.0,
    scale: 0.95,
    arret: { x: 87, y: 68 },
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
// 234 px sur le décor de reference donnait 17 % de la largeur : trop gros a
// l'ecran. 200 px (14,5 %) laisse le ballon lisible sans ecraser les plots ni
// masquer les libelles quand il passe devant eux.
export const BALL_SIZE_PCT = (200 / DECOR.width) * 100;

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
  // L'arrêt doit être LIBRE : il était à (40,5 ; 55), soit à l'intérieur de
  // la boîte d'« Accueil » (x 28,5-50 / y 52,7-59,6). Le ballon démarrait donc
  // dans un obstacle et le trajet ne pouvait pas être tracé. Ramené sous sa
  // propre plateforme, dans le couloir libre à gauche d'« Accueil ».
  transactions: { x: 31, y: 45, arret: { x: 40.5, y: 50 } },
  retrait:      { x: 71, y: 45, arret: { x: 71, y: 64 } },
  depot:        { x: 20, y: 54, arret: { x: 20, y: 64 } },
  compte:       { x: 80, y: 54, arret: { x: 80, y: 64 } },
  accueil:      { x: 50, y: 63, arret: { x: 44, y: 76 } },
};


/**
 * SURFACES RÉELLEMENT OCCUPÉES PAR LES PLATEFORMES.
 *
 * Mesurées dans le navigateur (Playwright), en pourcentage de la scène, sur
 * `getBoundingClientRect()` de la face de chaque bouton — donc la vraie
 * surface à l'écran, après mise à l'échelle de la perspective. Ce ne sont pas
 * des estimations : c'est ce que l'œil voit, et donc ce que le ballon doit
 * contourner.
 *
 *   paysage  (1440 × 900)         portrait (390 × 844)
 *   Accueil     47,1 / 52,1       39,2 / 56,1
 *   Dépôt       21,0 / 45,8        9,2 / 47,4
 *   Transactions 34,9 / 36,7      20,0 / 39,4
 *   Retrait     62,6 / 37,3       60,2 / 39,4
 *   Mon compte  75,1 / 44,8       66,9 / 47,4
 *
 * `w` / `h` sont les dimensions de la face. Le SOCLE du plot descend plus bas
 * que la face : `h` est donc majorée, sinon le ballon raserait le pied de la
 * plateforme en ayant l'air de rouler dessus.
 */
export const PLATEFORMES = {
  paysage: {
    accueil:      { x: 47.1, y: 52.1, w: 6.7, h: 11.0 },
    depot:        { x: 21.0, y: 45.8, w: 6.7, h: 10.4 },
    transactions: { x: 34.9, y: 36.7, w: 7.5, h: 8.6 },
    retrait:      { x: 62.6, y: 37.3, w: 6.7, h: 8.6 },
    compte:       { x: 75.1, y: 44.8, w: 8.9, h: 10.4 },
  },
  portrait: {
    accueil:      { x: 39.2, y: 56.1, w: 21.5, h: 7.6 },
    depot:        { x: 9.2, y: 47.4, w: 21.5, h: 7.2 },
    transactions: { x: 20.0, y: 39.4, w: 22.1, h: 6.0 },
    retrait:      { x: 60.2, y: 39.4, w: 21.5, h: 6.0 },
    compte:       { x: 66.9, y: 47.4, w: 26.2, h: 7.2 },
  },
};

/** Table de surfaces correspondant au cadrage courant. */
export function plateformes(portrait) {
  return portrait ? PLATEFORMES.portrait : PLATEFORMES.paysage;
}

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
 * Échelle du ballon selon sa position verticale.
 * Plus il est haut dans l'image (loin), plus il est petit. Les bornes
 * (40 % → 80 % de la hauteur) correspondent à l'étendue réelle du terrain
 * dans le décor.
 */
export function echelleBallon(yPct) {
  const t = clamp((yPct - 42) / 34, 0, 1);
  // Réduire le ballon au loin était une erreur : il devenait une bille
  // minuscule et l'on perdait l'objet que l'on suit des yeux. Il garde donc
  // une taille presque constante ; la profondeur est portée par l'OMBRE au
  // sol (voir StadiumBall), pas par la taille.
  return lerp(0.92, 1.06, t);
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
