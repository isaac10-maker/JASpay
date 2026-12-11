/**
 * PuceArc — l'arc vert et blanc, en réduction, pour ouvrir une ligne de texte.
 *
 * C'est le même dessin que `ArcJaspay` (le logo), à l'échelle d'une puce. Il
 * sert dans le bandeau d'annonces et dans la pellicule des messages : le
 * pictogramme qui précède un message, c'est l'arc du logo, pas une étoile.
 *
 * Rendu en SVG et non en image : à 12 px, un fichier bitmap serait flou.
 */

import { memo } from 'react';

function PuceArc({ taille = 12, className = '', teinte = '#a3ff12' }) {
  return (
    <svg
      className={className}
      viewBox="0 0 30 36"
      height={taille}
      width={(taille * 30) / 36}
      role="presentation"
      aria-hidden="true"
      focusable="false"
    >
      {/* Quatre plumes vertes, puis la plume blanche de tête. Tracés réduits
          aux mêmes proportions que le logo : aucune simplification, sinon la
          puce ne ressemblerait plus à l'arc. */}
      <path d="M24 0c2.6 6 2.8 22 1.2 36H24c.6-12 .2-24-.9-36z" fill={teinte} />
      <path d="M24.6 5.6c-3 .1-5.6.8-7.4 1.9 2.4.2 5 .5 7.2 1z" fill={teinte} />
      <path d="M25.4 11.7c-4.2.2-7.6 1.2-10.2 3.1 3.3.2 7 .7 10 1.5z" fill={teinte} />
      <path d="M26 18.4c-5.6.3-10 1.9-13.4 4.5 4.3-.2 9.2.2 13.2 1.2z" fill={teinte} />
      <path d="M26.6 25.6c-7 .4-12.4 2.6-16.6 6 5.4-.5 11.4 0 16.4 1.3z" fill={teinte} />
      <path d="M25.2 0c-2.4 4.4-3.4 9.9-3.4 15.5s1 11.1 3.4 15.5c1.8-1.6 2.8-4.1 2.8-7V7c0-2.9-1-5.4-2.8-7z" fill="#ffffff" />
    </svg>
  );
}

export default memo(PuceArc);
