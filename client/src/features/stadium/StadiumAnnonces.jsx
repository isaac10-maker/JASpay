/**
 * StadiumAnnonces — le bandeau d'annonces du jour, collé sous le header.
 *
 * ===========================================================================
 * LE GESTE : LE MESSAGE ENTRE SOUS LE PETIT « JASpay »
 * ===========================================================================
 * À gauche du bandeau, un cartouche fixe et opaque porte l'arc du logo puis le
 * mot « JASpay » en petit. Les messages défilent de droite à gauche, en continu,
 * et DISPARAISSENT SOUS ce cartouche : c'est le cartouche qui les masque, pas un
 * fondu.
 *
 * Pour que la disparition soit réelle, la fenêtre du message commence SOUS le
 * cartouche (`overflow: hidden` d'un côté, cartouche au-dessus dans l'empilement
 * de l'autre). Quand le texte passe derrière, il est rogné net — on ne le voit
 * plus.
 *
 * ===========================================================================
 * CE QUI N'A PAS CHANGÉ
 * ===========================================================================
 * La source (table `announcements`, type `marquee`, filtrée par les jours
 * choisis par l'administrateur), le message de secours, le respect de
 * `prefers-reduced-motion` (le message s'affiche alors à plat, sans glisser),
 * et le fait que ce bandeau est utilisé par l'accueil de l'ordinateur comme par
 * la coquille mobile.
 */

import { memo, useEffect, useState } from 'react';
import PuceArc from './PuceArc';
import { useAnnonces } from '../../hooks/useAnnonces';
import '../../styles/annonces.css';

/** Temps pendant lequel un message reste lisible avant de céder la place. */
const DUREE_MESSAGE = 7000;

function StadiumAnnonces() {
  const messages = useAnnonces();
  const [reduit, setReduit] = useState(false);

  // Préférence d'accessibilité : le bandeau ne défile pas, il reste lisible.
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduit(mq.matches);
    const surChangement = (e) => setReduit(e.matches);
    mq.addEventListener('change', surChangement);
    return () => mq.removeEventListener('change', surChangement);
  }, []);

  if (!messages.length) return null;

  /* DEUX COPIES DU MÊME CONTENU, CÔTE À CÔTE.
     La piste glisse de la moitié de sa propre largeur, puis reprend : quand la
     première copie est sortie, la seconde est exactement à sa place. Le
     défilement est donc CONTINU, sans trou et sans redémarrage visible.
     (Une version précédente faisait entrer le message une seule fois puis
     s'arrêtait : le bandeau se vidait après neuf secondes. C'était le bug.) */
  const boucle = [...messages, ...messages];
  const duree = Math.max(messages.length, 1) * 11;

  return (
    <div className="sd-annonces" role="marquee" aria-label="Annonces du jour">
      {/* Le cartouche : l'arc du logo + « JASpay » en petit. Il est AU-DESSUS
          de la piste dans l'empilement et opaque : le message qui défile
          disparaît donc réellement dessous, au lieu d'être simplement coupé. */}
      <span className="sd-annonces-cartouche" aria-hidden="true">
        <PuceArc taille={15} className="sd-annonces-cartouche-arc" />
        <span className="sd-annonces-cartouche-mot">JASpay</span>
      </span>

      <span className="sd-annonces-fenetre">
        <span
          className={`sd-annonces-piste${reduit ? ' sd-annonces-piste--fige' : ''}`}
          style={{ '--sd-annonces-duree': `${duree}s` }}
        >
          {boucle.map((texte, i) => (
            <span
              key={`${i}-${texte.slice(0, 12)}`}
              className="sd-annonces-item"
              aria-hidden={i >= messages.length ? 'true' : undefined}
            >
              {/* L'arc vert et blanc ouvre chaque message. */}
              <PuceArc taille={11} className="sd-annonces-arc" />
              {texte}
              <span className="sd-annonces-puce" aria-hidden="true">•</span>
            </span>
          ))}
        </span>
      </span>
    </div>
  );
}

export default memo(StadiumAnnonces);
