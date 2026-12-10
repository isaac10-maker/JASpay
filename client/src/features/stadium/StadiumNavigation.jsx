/**
 * StadiumNavigation — la barre d'onglets, en HAUT de la scène.
 *
 * ===========================================================================
 * ORDRE DES ONGLETS
 * ===========================================================================
 * Le propriétaire a tranché : on GARDE l'ordre du décor
 * (`Accueil · Dépôt · Transactions · Retrait · Mon compte`), et c'est le STYLE
 * de la maquette qui est repris — pastille bleue sur l'onglet courant, logo à
 * gauche, profil et bouton à droite.
 *
 * ===========================================================================
 * CE QUI VIENT DE LA MAQUETTE, ET CE QUI N'EN VIENT PAS
 * ===========================================================================
 * Repris :  logo + intitulés + pastille bleue + cloche + avatar + « Bonjour ».
 * Écarté :  le bouton de mode sombre (il n'existe pas dans l'application) et
 *           l'entrée « Administrateur » telle quelle (elle reste conditionnée
 *           aux rôles, comme avant : un compte simple ne la voit pas).
 *
 * ===========================================================================
 * CE QU'ELLE N'EST PAS
 * ===========================================================================
 * Ce n'est pas un doublon des plots : les plots restent la navigation
 * principale de la scène. Cette barre est le REPLI accessible — clavier,
 * lecteur d'écran, animations désactivées — et le repère visuel permanent.
 * Elle est toujours dans le DOM, donc toujours atteignable au clavier.
 */

import { memo } from 'react';
import { Link } from 'react-router-dom';
import { DESTINATIONS } from './stadium';
import { iconeScene } from './stadiumIcons';
import logoJaspay from '../../assets/images/stadium/stadium-logo.webp';

/** Initiales pour l'avatar : « Awa Traoré » → « AT ». Jamais plus de 2 lettres. */
function initiales(nom) {
  if (!nom) return null;
  return nom
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((m) => m[0]?.toUpperCase() ?? '')
    .join('');
}

function StadiumNavigation({
  destinationCourante,
  onChoisir,
  visible = false,
  avecAdministration = false,
  prenom,
  nomComplet,
  notifications = 0,
}) {
  const marque = initiales(nomComplet || prenom);

  return (
    <nav
      className={`sd-nav${visible ? '' : ' sd-nav--discret'}`}
      aria-label="Destinations du stade"
    >
      {/* Le logotype est aussi le retour à l'accueil : comportement attendu
          d'un logo, et cible toujours disponible. */}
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
              {/* Le pictogramme 3D accompagne le nom, comme sur la maquette :
                  portefeuille pour Dépôt, horloge pour Transactions, flèche
                  pour Retrait, maison pour Accueil, profil pour Mon compte. */}
              <img src={iconeScene(d.id)} alt="" aria-hidden="true" className="sd-nav-lien-icone" />
              {d.label}
            </button>
          </li>
        ))}
        {avecAdministration && (
          <li>
            <Link className="sd-nav-lien sd-nav-lien--admin" to="/admin">
              <span className="sd-nav-engrenage" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
                  <circle cx="12" cy="12" r="3.2" />
                  <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
                </svg>
              </span>
              Administration
            </Link>
          </li>
        )}
      </ul>

      {/* --- Bloc compte, à droite : exactement la composition de la maquette
          (cloche, filet vertical, avatar, « Bonjour, … »). ----------------- */}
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
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <path d="M14.86 17.08a23.85 23.85 0 0 0 4.14-.87.75.75 0 0 0 .47-.98 7.5 7.5 0 0 0-1.6-2.64.75.75 0 0 1-.16-.45V9.75a5.25 5.25 0 0 0-10.5 0v2.39a.75.75 0 0 1-.16.45 7.5 7.5 0 0 0-1.6 2.64.75.75 0 0 0 .47.98 23.85 23.85 0 0 0 4.14.87m5.75 0a2.25 2.25 0 0 1-4.5 0m4.5 0h-4.5" />
          </svg>
          {notifications > 0 && (
            <span className="sd-nav-pastille" aria-hidden="true">{notifications}</span>
          )}
        </button>

        <span className="sd-nav-filet" aria-hidden="true" />

        <Link to="/saved-numbers" className="sd-nav-profil">
          <span className="sd-nav-avatar" aria-hidden="true">
            {marque || (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                <circle cx="12" cy="8" r="3.6" />
                <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
              </svg>
            )}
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
