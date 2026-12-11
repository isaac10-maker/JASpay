/**
 * ArcJaspay — l'arc vert et blanc qui ouvre le logotype.
 *
 * ===========================================================================
 * CE QUE C'EST, EXACTEMENT
 * ===========================================================================
 * Sur la maquette validée, « JASpay » n'est pas posé nu : à sa gauche, une aile
 * descend en cinq plumes. Quatre sont vertes et pointent vers la gauche ; la
 * cinquième, tout en haut, est blanche. Leur arête commune est convexe, ce qui
 * donne l'impression que le mot est tiré vers la droite.
 *
 * ===========================================================================
 * POURQUOI UN DESSIN ET NON UN DÉCOUPAGE D'IMAGE
 * ===========================================================================
 * Le même arc sert à trois endroits et à trois tailles :
 *   · le header (≈ 26 px de haut) ;
 *   · le logo de la bannière d'accueil (≈ 40 px) ;
 *   · le bandeau défilant (≈ 12 px, en guise de puce).
 * Un découpage d'image serait flou au petit format, pèserait dans le paquet et
 * ne suivrait pas la couleur du contexte. Ici tout est vectoriel : net à toute
 * taille, et STRICTEMENT identique partout — c'est le même composant qui
 * s'affiche, donc les deux « JASpay » ont bien la même structure.
 */

import { memo, useId } from 'react';

/**
 * @param {number} [taille]  hauteur en pixels (la largeur suit le ratio 30:36)
 * @param {string} [className]
 * @param {string} [teinte]  couleur de l'aile (par défaut le lime de la charte)
 */
function ArcJaspay({ taille = 26, className = '', teinte = '#a3ff12' }) {
  const id = useId().replace(/[:]/g, '');
  const idDegrade = `arc-${id}`;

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
      <defs>
        {/* Le dégradé donne l'épaisseur lumineuse du lockup : l'aile s'assombrit
            légèrement vers son arête, elle n'est jamais plate. */}
        <linearGradient id={idDegrade} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={teinte} />
          <stop offset="70%" stopColor={teinte} />
          <stop offset="100%" stopColor={teinte} stopOpacity="0.72" />
        </linearGradient>
      </defs>

      {/* Le corps de l'aile : la bande dorsale qui relie les plumes. */}
      <path d="M24.0 0 C26.6 6 31.0 22 25.2 36 L24.0 36 C28.1 24 27.3 10 24.0 0Z" fill={`url(#${idDegrade})`} />

      {/* Les plumes vertes, de haut en bas. La dernière descend jusqu'en bas :
          c'est elle qui porte le mouvement du logo. */}
      <path d="M26.3 5.6C23.3 6.6 16.2 7.0 11.2 9.4C17.2 12.0 24.3 9.4 27.7 10.8Z" fill={`url(#${idDegrade})`} />
      <path d="M27.8 11.7C24.8 12.7 12.0 13.2 7.0 15.6C13.0 18.2 24.8 15.5 28.2 16.9Z" fill={`url(#${idDegrade})`} />
      <path d="M28.2 17.8C25.2 18.8 8.2 19.0 3.2 21.4C9.2 24.0 24.2 22.0 27.6 23.4Z" fill={`url(#${idDegrade})`} />
      <path d="M27.4 24.2C24.4 25.2 5.6 26.6 0.6 29.0C6.6 31.6 20.6 34.6 24.0 36.0Z" fill={`url(#${idDegrade})`} />

      {/* La plume blanche de tête : c'est elle qui « tire » le mot. */}
      <path d="M24.0 0.0C21.0 1.0 20.0 1.8 15.0 4.2C21.0 6.8 22.7 3.5 26.1 4.9Z" fill="#ffffff" />
    </svg>
  );
}

export default memo(ArcJaspay);
