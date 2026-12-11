/**
 * AccueilMobile — l'accueil des téléphones et tablettes (sous 1024 px).
 *
 * ===========================================================================
 * POURQUOI UNE COMPOSITION INDÉPENDANTE
 * ===========================================================================
 * L'accueil « stade » est une scène en perspective : cinq socles peints dans une
 * image, une balle qui roule, une caméra qui suit. Conçue pour un écran large,
 * elle ne se transpose pas : recadrée sur 390 px, les socles ne coïncident plus
 * avec les zones cliquables et les textes se chevauchent (c'est exactement ce
 * que le propriétaire a photographié).
 *
 * Plutôt que de réduire cette scène, on propose ici une composition qui lui
 * ressemble sans la singer : une bannière de stade, le vrai lockup JASpay, puis
 * cinq cartes — chacune avec son icône et son titre, directement cliquables.
 *
 * ===========================================================================
 * CE QUI EST PARTAGÉ AVEC L'ORDINATEUR
 * ===========================================================================
 * - les MÊMES assets (décor, lockup, icônes du système) ;
 * - les MÊMES destinations et les MÊMES routes protégées ;
 * - la MÊME source d'annonces (table `announcements`, sélection par jour) ;
 * - le MÊME contexte d'authentification. Aucun droit n'est élargi.
 *
 * ===========================================================================
 * PAS DE BALLE, PAS DE CAMÉRA
 * ===========================================================================
 * Sur un téléphone, l'animation coûte cher et les transitions doivent être
 * courtes. Les cartes naviguent directement ; le fondu d'entrée de page fait
 * la transition.
 */

import { memo } from 'react';
import { useNavigate } from 'react-router-dom';
import decorBandeau from '../../assets/images/stadium/stadium-decor-bandeau.webp';
import lockup from '../../assets/images/stadium/stadium-lockup.webp';
import ArcJaspay from '../stadium/ArcJaspay';
import { Icone } from '../stadium/stadiumIcons';
import { DESTINATIONS_MOBILE } from '../../components/MobileShell';

/** Une phrase d'aide par destination : utile, jamais du remplissage. */
const SOUS_TITRE = {
  '/': 'Le stade et vos raccourcis',
  '/depot': 'Recharger votre compte',
  '/transactions': 'Suivre vos demandes',
  '/retrait': 'Retirer vos gains',
  '/saved-numbers': 'Profil, numéros, sécurité',
};

function Carte({ destination, actif, onChoisir, large = false }) {
  return (
    <button
      type="button"
      className={`am-carte${large ? ' am-carte--large' : ''}${actif ? ' am-carte--actif' : ''}`}
      onClick={() => onChoisir(destination.to)}
      aria-current={actif ? 'page' : undefined}
    >
      <span className="am-carte-ico">
        <Icone nom={destination.icone} className="am-carte-glyphe" />
      </span>
      <span className="am-carte-texte">
        <span className="am-carte-titre">{destination.label}</span>
        <span className="am-carte-sous">{SOUS_TITRE[destination.to]}</span>
      </span>
    </button>
  );
}

function AccueilMobile({ destinationCourante = '/' }) {
  const navigate = useNavigate();
  const choisir = (to) => {
    if (to !== destinationCourante) navigate(to);
  };

  // Deux rangées : Dépôt / Retrait côte à côte, puis Accueil pleine largeur,
  // puis Transactions et Mon compte. L'ordre du menu (Accueil · Dépôt ·
  // Transactions · Retrait · Mon compte) est conservé dans la barre du bas ;
  // la grille, elle, place les gains et les sorties d'argent en premier.
  const parRoute = Object.fromEntries(DESTINATIONS_MOBILE.map((d) => [d.to, d]));

  return (
    <div className="am-contenu">
      {/* Bannière de stade compacte. Ce n'est pas une capture d'écran posée en
          fond : c'est le décor du site, recadré sur le terrain. */}
      <div className="am-banniere">
        <img className="am-banniere-img" src={decorBandeau} alt="" aria-hidden="true" decoding="async" />
        <div className="am-banniere-voile" aria-hidden="true" />
        <div className="am-banniere-texte">
          <span className="am-avant">Bienvenue sur</span>
          <img className="am-lockup" src={lockup} alt="JASpay" width="480" height="104" decoding="async" />
          <span className="am-accroche">
            Votre partenaire de confiance
            <br />
            pour toutes vos transactions
          </span>
          <span className="am-filet" aria-hidden="true" />
        </div>
      </div>

      {/* Titre pour l'accessibilité : le mot est dans l'image, un vrai titre
          reste indispensable aux lecteurs d'écran. */}
      <h1 className="am-titre-lecteur">Bienvenue sur JASpay — vos destinations</h1>

      <div className="am-grille">
        <Carte destination={parRoute['/depot']} actif={destinationCourante === '/depot'} onChoisir={choisir} />
        <Carte destination={parRoute['/retrait']} actif={destinationCourante === '/retrait'} onChoisir={choisir} />
        <Carte
          destination={parRoute['/']}
          actif={destinationCourante === '/'}
          onChoisir={choisir}
          large
        />
        <Carte
          destination={parRoute['/transactions']}
          actif={destinationCourante === '/transactions'}
          onChoisir={choisir}
          large
        />
        <Carte
          destination={parRoute['/saved-numbers']}
          actif={destinationCourante === '/saved-numbers'}
          onChoisir={choisir}
          large
        />
      </div>

      {/* Les deux repères de confiance du stade, conservés : ils font partie de
          l'identité validée et rassurent au premier écran. */}
      <div className="am-reperes">
        <div className="am-repere">
          <Icone nom="shield" className="am-repere-icone" />
          <span>
            <strong>Sécurisé &amp; fiable</strong>
            <em>Vos transactions sont protégées</em>
          </span>
        </div>
        <a
          className="am-repere am-repere--aide"
          href="https://wa.me/22897289785?s=t"
          target="_blank"
          rel="noopener noreferrer"
        >
          <Icone nom="headset" className="am-repere-icone" />
          <span>
            <strong>Besoin d&apos;aide ?</strong>
            <em>Contacter le support</em>
          </span>
        </a>
      </div>
    </div>
  );
}

export default memo(AccueilMobile);
