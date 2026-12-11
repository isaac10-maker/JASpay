/**
 * StadiumAnnonces — le bandeau d'annonces du jour, collé sous le header.
 *
 * ===========================================================================
 * LE GESTE : LE MESSAGE ENTRE SOUS LE PETIT « JASpay »
 * ===========================================================================
 * À gauche du bandeau, un cartouche fixe porte l'arc du logo puis le mot
 * « JASpay » en petit. Le message ne traverse pas l'écran : il ARRIVE PAR LA
 * DROITE, glisse vers la gauche et DISPARAÎT SOUS le cartouche. C'est
 * exactement le geste d'un bandeau d'information à la télévision, où le texte
 * sort sous le logo de la chaîne.
 *
 * Pour que la disparition soit réelle et pas un simple fondu, la fenêtre du
 * message commence SOUS le cartouche : elle est découpée par lui
 * (`overflow: hidden` + position du cartouche au-dessus dans l'empilement).
 * Quand le texte passe derrière, il est rogné net — on ne le voit plus.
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

import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import PuceArc from './PuceArc';
import { useAnnonces } from '../../hooks/useAnnonces';
import '../../styles/annonces.css';

/** Temps pendant lequel un message reste lisible avant de céder la place. */
const DUREE_MESSAGE = 7000;

function StadiumAnnonces() {
  const messages = useAnnonces();
  const [reduit, setReduit] = useState(false);
  const [index, setIndex] = useState(0);
  /* Un message plus large que la fenêtre ne peut pas « s'arrêter » pour être lu :
     sa fin serait rognée. On mesure donc, et dans ce cas seulement on le laisse
     TRAVERSER entièrement la fenêtre — c'est le geste des bandeaux d'info. */
  const fenetreRef = useRef(null);
  const [traverse, setTraverse] = useState(false);

  // Préférence d'accessibilité : au lieu d'un défilement, le message change
  // sans glisser. Un bandeau qui traverse l'écran en boucle est insupportable
  // pour qui a demandé moins d'animation.
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduit(mq.matches);
    const surChangement = (e) => setReduit(e.matches);
    mq.addEventListener('change', surChangement);
    return () => mq.removeEventListener('change', surChangement);
  }, []);

  const nombre = messages.length;

  useEffect(() => {
    if (nombre < 2 || reduit) return undefined;
    const t = setInterval(() => setIndex((i) => (i + 1) % nombre), DUREE_MESSAGE);
    return () => clearInterval(t);
  }, [nombre, reduit]);

  const texte = nombre ? messages[index % nombre] : '';

  useLayoutEffect(() => {
    if (!texte) return;
    const fenetre = fenetreRef.current;
    const message = fenetre?.querySelector('.sd-annonces-message');
    if (!fenetre || !message) return;
    // + 16 px de respiration : on préfère traverser plutôt que de finir rogné.
    setTraverse(message.scrollWidth > fenetre.clientWidth + 16);
  }, [texte]);

  if (!nombre) return null;

  return (
    <div className="sd-annonces" role="marquee" aria-label="Annonces du jour">
      {/* Le cartouche : l'arc du logo + « JASpay » en petit. Il est AU-DESSUS
          du message dans l'empilement, c'est donc lui qui le masque. */}
      <span className="sd-annonces-cartouche" aria-hidden="true">
        <PuceArc taille={15} className="sd-annonces-cartouche-arc" />
        <span className="sd-annonces-cartouche-mot">JASpay</span>
      </span>

      <span className="sd-annonces-fenetre" ref={fenetreRef}>
        {/* `key` change à chaque message : l'animation rejoue, le texte arrive
            donc réellement de la droite au lieu de glisser en place. */}
        <span
          key={`${index}-${texte.slice(0, 8)}`}
          className={`sd-annonces-message${reduit ? ' sd-annonces-message--fixe' : ''}${traverse ? ' sd-annonces-message--large' : ''}`}
          style={traverse ? { '--sd-annonces-traversee': `${Math.max(12, Math.round(texte.length / 7))}s` } : undefined}
        >
          {texte}
        </span>
      </span>
    </div>
  );
}

export default memo(StadiumAnnonces);
