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
import { Icone, ICONE_DESTINATION } from './stadiumIcons';

/** Durée du zoom, alignée sur l'animation CSS `sd-zoom-entree`. */
const DUREE_ZOOM = 640;

/** Durée du fondu en mouvement réduit. */
const DUREE_FONDU = 220;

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
      {/* L'icône agrandie vient du MÊME système que celles de la barre : le
          zoom dit « j'entre dans le portefeuille » sans changer de langage
          graphique au dernier moment. */}
      <span className="sd-zoom-icone">
        <Icone nom={ICONE_DESTINATION[destination.id] || 'home'} className="sd-zoom-glyphe" />
      </span>
      <span className="sd-zoom-nom">{destination.label}</span>
    </div>
  );
}
