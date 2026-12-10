/**
 * StadiumIcons — les icônes de la scène, en IMAGES, pas en traits.
 *
 * -------------------------------------------------------------------------
 * POURQUOI DES IMAGES ET PLUS DES SVG AU TRAIT
 * -------------------------------------------------------------------------
 * Le propriétaire a demandé les icônes de la maquette de référence : un
 * portefeuille en volume avec des billets qui entrent, des pièces empilées,
 * une horloge, une flèche pleine. Un trait de 2 px ne peut pas rendre cela.
 *
 * Les neuf pictogrammes sont donc des fichiers WebP dessinés à part (320 px,
 * dégradés de lumière, ombre portée douce), servis par le bundler : aucune
 * requête réseau supplémentaire, aucun octet en trop, et une netteté parfaite
 * jusqu'à 3× de densité.
 *
 * `ICONES_SCENE` = le pictogramme de chaque destination (celui que le zoom
 * d'ouverture agrandit), `ICONES_APP` = les pictogrammes du reste de
 * l'application (sécurité, support, onglets).
 */

import accueil from '../../assets/icons/home.webp';
import depot from '../../assets/icons/wallet.webp';
import transactions from '../../assets/icons/clock.webp';
import retrait from '../../assets/icons/arrow-up.webp';
import compte from '../../assets/icons/user.webp';
import don from '../../assets/icons/handshake.webp';
import securite from '../../assets/icons/shield.webp';
import support from '../../assets/icons/headset.webp';
import pieces from '../../assets/icons/coin.webp';
import engrenage from '../../assets/icons/gear.webp';

/** Pictogramme de chaque destination du stade. */
export const ICONES_SCENE = {
  accueil,
  depot,
  transactions,
  retrait,
  compte,
  don,
};

/** Pictogrammes réutilisables ailleurs dans l'application. */
export const ICONES_APP = {
  securite,
  support,
  pieces,
  engrenage,
};

/** Retrouve l'icône d'une destination, avec repli sur l'accueil. */
export function iconeScene(id) {
  return ICONES_SCENE[id] || accueil;
}

export { securite, support, pieces, don, engrenage };
