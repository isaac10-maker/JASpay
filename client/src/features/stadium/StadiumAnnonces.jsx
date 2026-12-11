import { memo, useEffect, useState } from 'react';
import PuceArc from './PuceArc';
import { useAnnonces } from '../../hooks/useAnnonces';
import '../../styles/annonces.css';

function StadiumAnnonces() {
  const messages = useAnnonces();
  const [reduit, setReduit] = useState(false);

  // Préférence d'accessibilité : au lieu d'un défilement continu, le message
  // change en fondu. Un bandeau qui traverse l'écran en boucle est
  // insupportable pour qui a demandé moins d'animation.
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduit(mq.matches);
    const surChangement = (e) => setReduit(e.matches);
    mq.addEventListener('change', surChangement);
    return () => mq.removeEventListener('change', surChangement);
  }, []);

  // Deux copies : quand la première sort de l'écran, la seconde prend le relais
  // sans trou visible.
  const boucle = messages.length ? [...messages, ...messages] : [];
  const duree = Math.max(messages.length, 1) * 9;

  return (
    <div className="sd-annonces" role="marquee" aria-label="Annonces du jour">
      <div
        className={`sd-annonces-piste${reduit ? ' sd-annonces-piste--fige' : ''}`}
        style={{ '--sd-annonces-duree': `${duree}s` }}
      >
        {boucle.map((texte, i) => (
          <span
            key={`${i}-${texte.slice(0, 12)}`}
            className="sd-annonces-item"
            aria-hidden={i >= messages.length}
          >
            {/* L'arc vert et blanc du logo ouvre chaque message. */}
            <PuceArc taille={11} className="sd-annonces-arc" />
            {texte}
            <span className="sd-annonces-puce" aria-hidden="true">•</span>
          </span>
        ))}
      </div>
    </div>
  );
}

export default memo(StadiumAnnonces);
