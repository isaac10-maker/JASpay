/**
 * StadiumNavigation — le repli utilisable en toutes circonstances.
 *
 * ---------------------------------------------------------------------------
 * POURQUOI UNE BARRE EN PLUS DES PLATEFORMES
 * ---------------------------------------------------------------------------
 * Les plateformes sont le cœur de l'expérience, mais elles reposent sur une
 * image de fond et des animations. Si l'image ne charge pas, si l'utilisateur
 * a désactivé les animations, s'il navigue au clavier sur un petit écran ou
 * s'il utilise un lecteur d'écran, il doit POUVOIR naviguer quand même.
 *
 * Cette barre est donc :
 *   - toujours présente dans le DOM (pas d'affichage conditionnel) ;
 *   - masquée visuellement quand la scène fonctionne (`sd-nav--discret`) mais
 *     jamais `display:none`, donc toujours atteignable au clavier ;
 *   - rendue en évidence dès que les animations sont désactivées ou que la
 *     scène est en mode simplifié.
 *
 * C'est un vrai <nav> avec une liste de liens : la structure attendue par les
 * technologies d'assistance.
 */

import { memo } from 'react';
import { Link } from 'react-router-dom';
import { DESTINATIONS } from './stadium';

/**
 * `avecAdministration` : les comptes administrateur voyaient autrefois six
 * entrées (les cinq destinations + l'administration). Le propriétaire ne veut
 * ni sixième plateforme, ni sixième trajet de ballon : le bouton est donc
 * ajouté ICI, dans la même barre, à la suite des autres, sans toucher au
 * décor ni aux trajectoires. Les autres comptes ne le voient pas.
 */
function StadiumNavigation({
  destinationCourante,
  onChoisir,
  visible = false,
  avecAdministration = false,
}) {
  return (
    <nav
      className={`sd-nav${visible ? '' : ' sd-nav--discret'}`}
      aria-label="Destinations du stade"
    >
      <ul>
        {DESTINATIONS.map((d) => (
          <li key={d.id}>
            <button
              type="button"
              className="sd-nav-lien"
              onClick={() => onChoisir(d.id)}
              aria-current={destinationCourante === d.id ? 'page' : undefined}
            >
              {d.label}
            </button>
          </li>
        ))}
        {avecAdministration && (
          <li>
            <Link className="sd-nav-lien sd-nav-lien--admin" to="/admin">
              Administration
            </Link>
          </li>
        )}
      </ul>
    </nav>
  );
}

export default memo(StadiumNavigation);
