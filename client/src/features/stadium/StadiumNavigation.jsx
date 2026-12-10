/**
 * StadiumNavigation — le header du stade, calé sur la maquette de référence.
 *
 * ===========================================================================
 * CE QUE LA MAQUETTE MONTRE, ET QUI EST REPRODUIT ICI
 * ===========================================================================
 *   - bandeau horizontal en haut, fond bleu nuit très sombre et translucide ;
 *   - verre discret (`backdrop-filter` léger, PAS de flou massif) ;
 *   - filet inférieur fin et lumineux (cyan) qui sépare le header du terrain ;
 *   - onglet actif : pastille bleu stade + liseré et halo VERT NÉON ;
 *   - texte blanc pur dans tous les états (`#FFFFFF`), jamais de texte noir ;
 *   - à droite : cloche, filet vertical, avatar rond, « Bonjour, … ».
 *
 * ---------------------------------------------------------------------------
 * POURQUOI LE TEXTE RESTE BLANC SUR L'ONGLET ACTIF
 * ---------------------------------------------------------------------------
 * Une version précédente passait le libellé actif en bleu sur fond bleu clair :
 * lisible, mais ce n'est pas la maquette — et cela créait un contraste faible.
 * Ici, la sélection se lit par l'ÉCLAIRAGE (vert néon), pas par un changement
 * de couleur du texte.
 *
 * ===========================================================================
 * ORDRE DES ONGLETS
 * ===========================================================================
 * L'ordre du décor est conservé (décision du propriétaire) :
 * Accueil · Dépôt · Transactions · Retrait · Mon compte.
 */

import { memo } from 'react';
import { Link } from 'react-router-dom';
import { DESTINATIONS } from './stadium';
import logoJaspay from '../../assets/images/stadium/stadium-logo.webp';
import { Icone, ICONE_DESTINATION } from './stadiumIcons';

function StadiumNavigation({
  destinationCourante,
  onChoisir,
  visible = false,
  avecAdministration = false,
  prenom,
  notifications = 0,
}) {
  return (
    <nav
      className={`sd-nav${visible ? '' : ' sd-nav--discret'}`}
      aria-label="Destinations du stade"
    >
      <Link to="/" className="sd-nav-marque" aria-label="JASpay — accueil">
        <img src={logoJaspay} alt="JASpay" width="1290" height="200" />
      </Link>

      <ul className="sd-nav-onglets">
        {DESTINATIONS.map((d) => (
          <li key={d.id}>
            <button
              type="button"
              className="sd-nav-lien"
              onClick={() => onChoisir(d.id)}
              aria-current={destinationCourante === d.id ? 'page' : undefined}
            >
              <Icone
                nom={ICONE_DESTINATION[d.id]}
                className="sd-nav-lien-icone"
              />
              <span className="sd-nav-lien-texte">{d.label}</span>
            </button>
          </li>
        ))}
        {avecAdministration && (
          <li>
            <Link className="sd-nav-lien sd-nav-lien--admin" to="/admin">
              <Icone nom="gear" className="sd-nav-lien-icone" />
              <span className="sd-nav-lien-texte">Administration</span>
            </Link>
          </li>
        )}
      </ul>

      <div className="sd-nav-compte">
        <button
          type="button"
          className="sd-nav-cloche"
          aria-label={
            notifications > 0
              ? `${notifications} notification${notifications > 1 ? 's' : ''}`
              : 'Aucune notification'
          }
        >
          <Icone nom="bell" className="sd-nav-cloche-icone" />
          {notifications > 0 && (
            <span className="sd-nav-pastille" aria-hidden="true">{notifications}</span>
          )}
        </button>

        <span className="sd-nav-filet" aria-hidden="true" />

        {/* Profil : une SILHOUETTE HUMAINE, jamais des initiales. Le lien
            conserve exactement la même destination qu'avant (/saved-numbers). */}
        <Link to="/saved-numbers" className="sd-nav-profil">
          <span className="sd-nav-avatar" aria-hidden="true">
            <Icone nom="user" className="sd-nav-avatar-icone" titre={undefined} />
          </span>
          <span className="sd-nav-salut">
            {prenom ? <>Bonjour, <strong>{prenom}</strong></> : 'Bonjour'}
          </span>
        </Link>
      </div>
    </nav>
  );
}

export default memo(StadiumNavigation);
