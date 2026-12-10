/**
 * StadiumTitre — « Bienvenue sur JASpay » + accroche, sous le header.
 *
 * ===========================================================================
 * POURQUOI CE BLOC EST EN HTML ET NON DANS LE DÉCOR
 * ===========================================================================
 * Le titre était PEINT dans l'ancienne image du stade. Il a disparu quand le
 * décor a été recomposé (nettoyage des panneaux latéraux et du slogan) — et ce
 * n'était pas voulu : il fait partie de la direction artistique validée.
 *
 * Deux façons de le remettre :
 *   1. le repeindre dans l'image  → flou au-delà de la définition, illisible par
 *      un lecteur d'écran, impossible à traduire, et une couture visible entre
 *      l'ancien et le nouveau décor ;
 *   2. le poser en HTML (choix retenu) → net à n'importe quelle résolution, sur
 *      la couche la plus lointaine de la parallaxe, lu par les technologies
 *      d'assistance, et qui ne bouge pas quand la caméra suit le ballon.
 *
 * ===========================================================================
 * STABILITÉ
 * ===========================================================================
 * Ce bloc vit dans `.sd-fixe`, la couche qui n'est JAMAIS transformée : ni par
 * la caméra, ni par le trajet du ballon. Il est ancré sous le header par un
 * `top` en pourcentage de la scène.
 */

import { memo } from 'react';
import logoJaspay from '../../assets/images/stadium/stadium-lockup.webp';

function StadiumTitre() {
  return (
    <div className="sd-titre">
      {/* Le h1 reste le titre principal de la page pour l'accessibilité ; il
          est ici VISIBLE, ce qui est encore mieux qu'un texte masqué. */}
      <h1 className="sd-titre-bloc">
        <span className="sd-titre-avant">Bienvenue sur</span>
        {/* Le lockup vient de la maquette : le prisme vert à gauche, puis
            « JAS » en blanc et « pay » en vert. C'est l'image d'origine
            détourée, pas une reconstruction typographique — la casse, les
            graisses et l'inclinaison sont donc exactement celles du logo. */}
        <img
          className="sd-titre-logo"
          src={logoJaspay}
          alt="JASpay"
          width="1338"
          height="267"
          decoding="async"
        />
        <span className="sd-titre-accroche">
          Votre partenaire de confiance
          <br />
          pour toutes vos transactions
        </span>
        <span className="sd-titre-filet" aria-hidden="true" />
      </h1>
    </div>
  );
}

export default memo(StadiumTitre);
