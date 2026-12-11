/**
 * PuceArc — l'arc vert et blanc, en réduction, pour ouvrir une ligne de texte.
 *
 * C'est le même dessin que `ArcJaspay` (le logo), à l'échelle d'une puce. Il
 * ouvre le cartouche « JASpay » du bandeau d'annonces : le pictogramme qui
 * précède le message, c'est l'arc du logo.
 *
 * Réglé pour le très petit format : les plumes sont plus espacées que sur le
 * grand logo, sinon leurs séparations disparaissent à 12–14 px et l'arc devient
 * une simple tache verte.
 *
 * Rendu en SVG et non en image : à cette taille, un fichier bitmap serait flou.
 */

import { memo } from 'react';

function PuceArc({ taille = 14, className = '', teinte = '#a3ff12' }) {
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
      {/* Le corps de l'aile, qui relie les plumes. */}
      <path d="M23.0 0C25.4 6 30.2 22 24.1 36H23.0C27.4 24 26.6 10 23.0 0z" fill={teinte} />
      <path d="M25.4 5.2C22.9 6.4 17.7 5.2 12.2 7.4C18.7 9.8 23.9 8.3 26.7 9.5Z" fill={teinte} />
      <path d="M27.2 11.7C24.7 12.9 13.5 11.4 8.0 13.6C14.5 16.0 24.8 15.0 27.6 16.2Z" fill={teinte} />
      <path d="M27.6 18.4C25.1 19.6 9.1 17.6 3.6 19.8C10.1 22.2 24.2 21.7 27.0 22.9Z" fill={teinte} />
      <path d="M26.5 25.2C24.0 26.4 6.3 24.4 0.8 26.6C7.3 29.0 20.5 34.1 23.3 35.3Z" fill={teinte} />

      {/* La plume blanche de tête. */}
      <path d="M23.0 0.0C20.5 1.2 21.1 0.4 15.6 2.6C22.1 5.0 22.2 2.9 25.0 4.1Z" fill="#ffffff" />
    </svg>
  );
}

export default memo(PuceArc);
