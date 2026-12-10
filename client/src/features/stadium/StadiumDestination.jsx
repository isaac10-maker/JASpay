/**
 * StadiumDestination — une plateforme du stade : c'est ELLE qui est le bouton.
 *
 * ===========================================================================
 * CE QUI CHANGE AVEC CETTE VERSION
 * ===========================================================================
 * 1. LA PLATEFORME EST LE BOUTON.
 *    Plus de pastille superposée : le <button> épouse exactement la surface
 *    visible du socle (mesurée sur le décor, voir ZONES_PAYSAGE dans
 *    stadium.js). Tout clic ou toucher sur le plot ouvre sa destination.
 *
 * 2. PLUS D'ICÔNE SUPERPOSÉE.
 *    Le pictogramme du plot est déjà PEINT dans le décor (le portefeuille vert
 *    sur « Dépôt », la maison blanche sur « Accueil »…). Aucune icône n'est
 *    donc rendue ici : deux pictogrammes superposés étaient précisément le
 *    « doublon » signalé. Ce que le modèle de bouton n'avait pas, en revanche,
 *    c'était le NOM de la destination : il est désormais gravé sur la face
 *    avant, exactement là où le socle offre sa surface verticale.
 *
 * 3. LE NOM EST GRAVÉ, PAS POSÉ.
 *    `text-shadow` simple = étiquette collée. Ici : creux sombre au-dessus,
 *    liséré lumineux en dessous, très légère transparence pour laisser passer
 *    le grain du décor, et inclinaison qui suit la fuite de la perspective.
 *    Voir `.sd-dest-label` dans stadium.css.
 *
 * 4. LE ZOOM D'OUVERTURE A TOUJOURS SON ICÔNE.
 *    L'animation d'entrée agrandit un pictogramme (StadiumZoom). Comme il n'y
 *    a plus d'icône dans le bouton, la destination expose `icone` : une image
 *    dessinée à part, dans le style 3D de la maquette (stadiumIcons.js).
 */

import { memo } from 'react';

function StadiumDestination({
  destination,
  actif = false,
  selectionne = false,
  desactive = false,
  onChoisir,
}) {
  const { id, label, x, y, w, h, description, frontal = false } = destination;

  return (
    <button
      type="button"
      className="sd-dest"
      data-actif={actif || undefined}
      data-selectionne={selectionne || undefined}
      data-frontal={frontal || undefined}
      style={{
        // Le socle est décrit par son RECTANGLE mesuré sur le décor : le bouton
        // se pose exactement dessus, sans marge inventée.
        left: `${x}%`,
        top: `${y}%`,
        width: `${w}%`,
        height: `${h}%`,
        // Taille du nom, en cqi (1 % de la largeur de la scène) proportionnelle
        // à la largeur du plot : le nom occupe toujours la même part du socle.
        '--sd-nom': `${(w * 0.074).toFixed(2)}cqi`,
      }}
      onClick={() => onChoisir(id)}
      disabled={desactive}
      aria-current={selectionne ? 'page' : undefined}
      aria-label={`${label} — ${description}`}
    >
      {/* La face avant du socle : c'est là que le nom est gravé. `data-nom`
          porte le texte pour l'effet de creux (deux copies décalées en CSS). */}
      <span className="sd-dest-label" data-nom={label}>
        {label}
      </span>

      {/* Halo de sélection : il épouse le pied du socle, jamais le dessus. */}
      <span className="sd-dest-halo" aria-hidden="true" />
    </button>
  );
}

export default memo(StadiumDestination);
