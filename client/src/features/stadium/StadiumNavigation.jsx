/**
 * StadiumNavigation — la barre d'onglets, en HAUT de la scène.
 *
 * ===========================================================================
 * POURQUOI ELLE SUIT LE MODÈLE DE LA MAQUETTE
 * ===========================================================================
 * Le propriétaire a fourni une image de référence : les onglets sont en haut,
 * le logo JASpay à gauche, l'onglet courant porte une pastille bleue.
 *
 * Ce fichier ne fait QUE la barre d'onglets :
 *   - le logo (image officielle, aucun logo fabriqué) ;
 *   - les cinq destinations, dans l'ordre du décor ;
 *   - l'entrée « Administration », ajoutée pour les comptes qui y ont droit.
 * Le bouton de mode sombre de la maquette n'est PAS repris : il n'existe pas
 * dans l'application, l'ajouter aurait été un faux contrôle.
 *
 * ===========================================================================
 * CE QU'ELLE N'EST PAS
 * ===========================================================================
 * Ce n'est pas un doublon des plots : les plots restent la navigation
 * principale de la scène. Cette barre est le REPLI accessible — clavier,
 * lecteur d'écran, animations désactivées, écran trop petit — et c'est aussi
 * le repère visuel qui dit en permanence où l'on se trouve.
 *
 * Elle est toujours dans le DOM (jamais `display: none`), donc toujours
 * atteignable au clavier, même quand les plots suffisent.
 */

import { memo } from 'react';
import { Link } from 'react-router-dom';
import { DESTINATIONS } from './stadium';
import logoJaspay from '../../assets/images/stadium/stadium-logo.webp';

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
      {/* Le logo est un lien vers l'accueil : c'est le comportement attendu
          d'un logotype, et il donne une cible de retour toujours disponible. */}
      <Link to="/" className="sd-nav-marque" aria-label="JASpay — accueil">
        <img src={logoJaspay} alt="JASpay" width="1290" height="200" />
      </Link>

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
