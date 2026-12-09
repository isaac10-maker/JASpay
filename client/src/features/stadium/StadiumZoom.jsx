/**
 * StadiumZoom — l'entrée dans la page, par l'icône de la plateforme.
 *
 * ---------------------------------------------------------------------------
 * L'IDÉE
 * ---------------------------------------------------------------------------
 * Quand le ballon arrive sur « Dépôt », l'icône du portefeuille grandit
 * jusqu'à emplir l'écran : on a l'impression d'entrer DANS le portefeuille,
 * et la page de dépôt s'ouvre derrière. Chaque plateforme ouvre ainsi sa
 * propre page, avec sa propre icône.
 *
 * ---------------------------------------------------------------------------
 * POURQUOI UN CLONE DANS UN CALQUE FIXE
 * ---------------------------------------------------------------------------
 * L'icône d'origine est un enfant du bouton, lui-même dans la scène, qui est
 * rognée (`overflow: hidden`) et mise à l'échelle par la caméra. Agrandir
 * l'icône sur place la ferait découper par ce rognage. On rend donc une COPIE
 * de l'icône dans un calque `position: fixed` posé au-dessus de tout : elle
 * grandit librement, sans toucher au bouton ni au trajet du ballon.
 *
 * ---------------------------------------------------------------------------
 * LE MOMENT DE LA NAVIGATION
 * ---------------------------------------------------------------------------
 * La page n'est ouverte qu'à la FIN du zoom (voir `onTermine`). Ouvrir avant
 * ferait disparaître la scène au milieu du mouvement. Un minuteur de secours
 * existe : si l'animation ne se déclenche pas (onglet en arrière-plan, moteur
 * qui ignore les animations), la navigation a quand même lieu — jamais de
 * blocage sur un écran intermédiaire.
 */

import { useEffect, useRef } from 'react';

/** Durée du zoom, alignée sur l'animation CSS `sd-zoom-entree`. */
const DUREE_ZOOM = 640;

/** Durée du fondu en mouvement réduit. */
const DUREE_FONDU = 220;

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
    default:
      return null;
  }
}

/**
 * @param {{icon: string, label: string}} destination  plateforme choisie
 * @param {boolean} reduireMouvement                    préférence système
 * @param {() => void} onTermine                        appelé une seule fois
 */
export default function StadiumZoom({ destination, reduireMouvement = false, onTermine }) {
  const finiRef = useRef(false);
  const rappelRef = useRef(onTermine);
  rappelRef.current = onTermine;

  useEffect(() => {
    const duree = reduireMouvement ? DUREE_FONDU : DUREE_ZOOM;
    // Filet de sécurité : on n'attend pas un événement d'animation, qui ne
    // se déclenche pas si l'onglet est en arrière-plan.
    const t = setTimeout(() => {
      if (finiRef.current) return;
      finiRef.current = true;
      rappelRef.current?.();
    }, duree + 40);
    return () => clearTimeout(t);
  }, [reduireMouvement]);

  return (
    <div className="sd-voile-zoom" role="presentation" aria-hidden="true">
      <span className="sd-zoom-icone">
        <Icone nom={destination.icon} />
      </span>
      <span className="sd-zoom-nom">{destination.label}</span>
    </div>
  );
}
