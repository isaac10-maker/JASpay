/**
 * StadiumIcons — LE système d'icônes de JASpay.
 *
 * ===========================================================================
 * UN SEUL SYSTÈME, POUR MOBILE, TABLETTE ET ORDINATEUR
 * ===========================================================================
 * Même grille (24 × 24, zone utile 20 × 20), même épaisseur de trait (1,7),
 * mêmes arrondis, même langage de couleur. Une icône posée dans une carte
 * mobile, dans la barre du bas ou dans le header du stade est donc
 * rigoureusement la même : elle ne « grossit » pas, elle change d'échelle.
 *
 * ===========================================================================
 * CE QUI REND LE TRAIT PREMIUM PLUTÔT QUE RUDIMENTAIRE
 * ===========================================================================
 *   1. une grille OPTIQUE : chaque forme est centrée à l'œil, pas au
 *      millimètre — c'est ce qui fait qu'un jeu d'icônes « s'aligne » ;
 *   2. un tracé principal net + une PARTIE ACCENT (lime) : le détail qui
 *      donne la profondeur (le couvercle du portefeuille, l'aiguille de
 *      l'horloge, la pastille du casque…) ;
 *   3. un halo lumineux très doux (`feGaussianBlur` sur le trait) : la matière
 *      lumineuse du stade, sans coloration criarde ;
 *   4. aucune couleur en dur sur le tracé : `currentColor` partout, donc le
 *      blanc au repos et le vert néon à l'état actif.
 *
 * Les identifiants de filtre sont uniques par instance (`useId`) : plusieurs
 * icônes sur la même page ne peuvent pas se voler leur halo.
 *
 * ===========================================================================
 * POURQUOI PAS UNE BIBLIOTHÈQUE TIERCE
 * ===========================================================================
 * Mélanger deux bibliothèques, c'est deux grilles, deux épaisseurs et deux
 * façons d'arrondir — cela se voit immédiatement. Les pictogrammes sont donc
 * dessinés ici, sur la même grille, et exportés par un seul composant.
 */

import { useId } from 'react';

/** Tracé principal : net, régulier, arrondi. */
const TRAIT = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.7,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
};

/** Accent : la partie « signal » du pictogramme, en vert lime. */
const ACCENT = {
  fill: 'none',
  stroke: 'var(--sd-icone-accent, #a3ff12)',
  strokeWidth: 1.7,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
};

/**
 * Chaque pictogramme = un tracé `principal` + une partie `accent` facultative.
 * L'accent n'est jamais décoratif : il porte une information (le rabat du
 * portefeuille, l'aiguille de l'horloge, le témoin du casque…).
 */
const TRACES = {
  /* Accueil — maison : le toit est accentué, comme un seuil éclairé. */
  home: {
    principal: (
      <>
        <path d="M4.1 10.9 12 4.4l7.9 6.5" />
        <path d="M6.3 10.2V19.6h11.4v-9.4" />
        <path d="M10.2 19.6v-4.5h3.6v4.5" />
      </>
    ),
    accent: <path d="M12 4.4 4.1 10.9" />,
  },

  /* Dépôt — portefeuille : le rabat accentué dit « on crédite ». */
  wallet: {
    principal: (
      <>
        <rect x="3.2" y="6.8" width="17.6" height="12.9" rx="2.8" />
        <path d="M6.6 6.8V5.5a1.9 1.9 0 0 1 1.9-1.9h6.6" />
        <path d="M16.1 13.2h2.3" />
      </>
    ),
    accent: <path d="M3.2 11.3h17.6" />,
    plein: <circle cx="16.4" cy="13.2" r="1.15" fill="var(--sd-icone-accent,#a3ff12)" stroke="none" />,
  },

  /* Transactions — horloge à remontée : l'aiguille est l'accent. */
  history: {
    principal: (
      <>
        <path d="M3.6 12a8.4 8.4 0 1 0 2.7-6.2" />
        <path d="M3.4 4.8v4.2h4.2" />
      </>
    ),
    accent: <path d="M12 7.6V12l3.1 1.9" />,
  },

  /* Retrait — flèche montante : la pointe est accentuée. */
  upload: {
    principal: (
      <>
        <path d="M12 19.6V6.2" />
        <path d="M8.4 19.6h7.2" />
      </>
    ),
    accent: <path d="M6.6 11 12 5.6l5.4 5.4" />,
  },

  /* Mon compte — silhouette humaine (tête + épaules), jamais des initiales. */
  user: {
    principal: (
      <>
        <circle cx="12" cy="8.3" r="3.7" />
        <path d="M4.8 20.1a7.2 7.2 0 0 1 14.4 0" />
      </>
    ),
    accent: <path d="M5.6 18.6a7.2 7.2 0 0 1 2.6-4.1" />,
  },

  /* Sécurité — bouclier coché. */
  shield: {
    principal: <path d="M12 3.5 5.2 6v5.9c0 3.9 2.8 6.9 6.8 8.3 4-1.4 6.8-4.4 6.8-8.3V6z" />,
    accent: <path d="m9.2 11.7 2.1 2.2 3.8-4.1" />,
  },

  /* Support — casque : le témoin du micro est l'accent. */
  headset: {
    principal: (
      <>
        <path d="M4.6 14.3v-2.1a7.4 7.4 0 0 1 14.8 0v2.1" />
        <rect x="2.9" y="13.3" width="3.7" height="5.9" rx="1.6" />
        <rect x="17.4" y="13.3" width="3.7" height="5.9" rx="1.6" />
      </>
    ),
    accent: <path d="M18.5 19.2a3.3 3.3 0 0 1-3.1 2.1h-2.1" />,
  },

  /* Administration — trois curseurs (lisible à 15 px, contrairement à un engrenage). */
  gear: {
    principal: (
      <>
        <path d="M3.5 7.3h3.9M12.4 7.3h8.1M3.5 12h7.8M16.5 12h4M3.5 16.7h2.5M10.7 16.7h9.8" />
        <circle cx="9.9" cy="7.3" r="2.2" />
        <circle cx="8.3" cy="16.7" r="2.2" />
      </>
    ),
    accent: <circle cx="14.2" cy="12" r="2.2" />,
  },

  /* Notifications — cloche : le battant est l'accent. */
  bell: {
    principal: (
      <>
        <path d="M18.1 9.6a6.1 6.1 0 0 0-12.2 0c0 4.3-1.8 5.7-1.8 5.7h15.8s-1.8-1.4-1.8-5.7z" />
        <path d="M9.7 18.3h4.6" />
      </>
    ),
    accent: <path d="M13.9 18.4a2 2 0 0 1-3.8 0" />
      ,
    plein: <circle cx="12" cy="9.4" r="1.05" fill="var(--sd-icone-accent,#a3ff12)" stroke="none" />,
  },

  /* Mes numéros — carnet. */
  notebook: {
    principal: (
      <>
        <rect x="5.6" y="3.6" width="12.9" height="16.8" rx="2.4" />
        <path d="M12.9 8.6h3.2M12.9 12.1h3.2" />
      </>
    ),
    accent: <path d="M9.4 3.6v16.8" />,
  },

  /* Menu — trois traits (header mobile). */
  menu: {
    principal: <path d="M4.4 7.6h15.2M4.4 12h15.2M4.4 16.4h15.2" />,
  },

  /* Retour — chevron. */
  back: {
    principal: <path d="M14.4 5.8 8.2 12l6.2 6.2" />,
  },

  /* Déconnexion — une porte qui s'ouvre, la flèche qui en sort.
     Le chambranle est le tracé principal ; la flèche, l'accent : c'est elle
     qui porte le sens (« je sors »), pas le rectangle. */
  logout: {
    principal: (
      <>
        <path d="M13.6 4.6H6.6a1.9 1.9 0 0 0-1.9 1.9v11a1.9 1.9 0 0 0 1.9 1.9h7" />
      </>
    ),
    accent: <path d="M15.9 8.6 19.4 12l-3.5 3.4M10.2 12h9" />,
  },
};

/**
 * Une icône du système.
 *
 * @param {string} nom        clé de TRACES ('home', 'wallet', …)
 * @param {number} [taille]   côté en pixels ; par défaut elle suit la police
 * @param {string} [className]
 * @param {string} [titre]    si fourni, l'icône devient informative (sinon elle
 *                            est décorative et masquée aux lecteurs d'écran)
 * @param {boolean} [halo]    halo lumineux (par défaut : oui, sauf si
 *                            l'utilisateur a demandé moins d'effets)
 */
export function Icone({ nom, taille, className = 'sd-icone', titre, halo = true }) {
  const trace = TRACES[nom];
  const id = useId();
  if (!trace) return null;
  const idHalo = `sd-halo-${id.replace(/[:]/g, '')}`;

  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      width={taille || undefined}
      height={taille || undefined}
      role={titre ? 'img' : undefined}
      aria-hidden={titre ? undefined : 'true'}
      focusable="false"
    >
      {titre ? <title>{titre}</title> : null}
      {halo && (
        <defs>
          {/* Halo : le même trait, flouté, très légèrement coloré. C'est la
              « finition lumineuse » du stade, à dose homéopathique : elle ne
              se voit pas comme un effet, elle donne du corps au tracé. */}
          <filter id={idHalo} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="0.55" />
          </filter>
        </defs>
      )}
      {halo && (
        <g filter={`url(#${idHalo})`} opacity="0.55" style={{ color: 'var(--sd-icone-lueur, #00d9ff)' }}>
          <g {...TRAIT} stroke="currentColor" strokeWidth="1.9">
            {trace.principal}
          </g>
        </g>
      )}
      <g {...TRAIT}>{trace.principal}</g>
      {trace.accent && <g {...ACCENT}>{trace.accent}</g>}
      {trace.plein}
    </svg>
  );
}

/** Table nom → tracé, pour les cas où l'on a besoin du contenu brut. */
export const ICONES = TRACES;

/** Noms disponibles — utile aux tests et à la documentation. */
export const NOMS_ICONES = Object.keys(TRACES);

/**
 * Correspondance destination → pictogramme : une seule source de vérité pour
 * la scène, la barre du stade, les cartes mobiles et la barre du bas.
 */
export const ICONE_DESTINATION = {
  accueil: 'home',
  depot: 'wallet',
  transactions: 'history',
  retrait: 'upload',
  compte: 'user',
};

export default Icone;
