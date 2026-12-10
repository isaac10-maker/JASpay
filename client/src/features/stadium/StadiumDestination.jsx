/**
 * StadiumDestination — une plateforme du stade, rendue comme un vrai contrôle.
 *
 * ---------------------------------------------------------------------------
 * POURQUOI DU HTML ET PAS UNE ZONE CLIQUABLE SUR L'IMAGE
 * ---------------------------------------------------------------------------
 * Les libellés tapés dans le PNG ne sont pas accessibles : ni lecteur d'écran,
 * ni navigation au clavier, ni zoom texte, ni contraste réglable. Chaque
 * destination est donc un <button> réel, posé à la position mesurée de sa
 * plateforme dans le décor.
 *
 * Le bouton ne recouvre QUE la face avant de la plateforme (icône + libellé) :
 * la surface tactile reste large sans empêcher le ballon de rouler devant.
 *
 * États visuels :
 *   - normal    : halo discret ;
 *   - survol    : halo plus marqué + la plateforme s'avance très légèrement ;
 *   - focus     : anneau visible (accessibilité clavier) ;
 *   - sélection : halo franc + libellé souligné ;
 *   - occupé    : pendant un déplacement, les autres plateformes sont inactives.
 */

import { memo } from 'react';

/** Icônes au trait, dessinées en SVG : nettes à toutes les tailles. */
function Icone({ nom }) {
  const commun = {
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': 'true',
  };
  switch (nom) {
    case 'wallet':
      return (
        <svg viewBox="0 0 24 24" className="sd-icon" {...commun}>
          <rect x="2.5" y="6" width="19" height="13" rx="2.5" />
          <path d="M2.5 10.5h19" />
          <path d="M16.5 15h2" />
        </svg>
      );
    case 'upload':
      return (
        <svg viewBox="0 0 24 24" className="sd-icon" {...commun}>
          <path d="M12 19V5" />
          <path d="M6 11l6-6 6 6" />
        </svg>
      );
    case 'history':
      return (
        <svg viewBox="0 0 24 24" className="sd-icon" {...commun}>
          <path d="M3.5 12a8.5 8.5 0 1 0 2.8-6.3" />
          <path d="M3.5 4.5V9H8" />
          <path d="M12 8v4.5l3 1.8" />
        </svg>
      );
    case 'user':
      return (
        <svg viewBox="0 0 24 24" className="sd-icon" {...commun}>
          <circle cx="12" cy="8" r="3.6" />
          <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
        </svg>
      );
    case 'home':
    default:
      return (
        <svg viewBox="0 0 24 24" className="sd-icon" {...commun}>
          <path d="M4 11.5 12 4.5l8 7" />
          <path d="M6.5 10.5V20h11v-9.5" />
        </svg>
      );
  }
}

function StadiumDestination({
  destination,
  actif = false,
  selectionne = false,
  desactive = false,
  onChoisir,
}) {
  const { id, label, scale, x, y, z } = destination;

  return (
    <button
      type="button"
      className="sd-dest"
      data-actif={actif || undefined}
      data-selectionne={selectionne || undefined}
      data-profond={z < 0.55 || undefined}
      style={{
        // Position mesurée sur le décor, en pourcentage de la scène.
        left: `${x}%`,
        top: `${y}%`,
        '--sd-scale': scale,
      }}
      onClick={() => onChoisir(id)}
      disabled={desactive}
      aria-current={selectionne ? 'page' : undefined}
      aria-label={`${label} — ${destination.description}`}
    >
      {/* LE BOUTON EST POSÉ SUR LE SOCLE, PAS AU-DESSUS.
          L'image de fond ne porte plus aucune icône peinte : ce sont ces
          boutons qui fournissent l'icône ET le libellé, à la place exacte de
          l'ancien symbole. Il n'y a donc plus de double icône — une seule, la
          vraie, celle qui réagit au survol, au focus clavier et au toucher. */}
      <span className="sd-dest-face">
        <span className="sd-dest-icon">
          <Icone nom={destination.icon} />
        </span>
        <span className="sd-dest-label">{label}</span>
      </span>
    </button>
  );
}

export default memo(StadiumDestination);
