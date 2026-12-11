/**
 * BandeAnnonces — la bande d'annonces du coin, façon journal télévisé.
 *
 * ===========================================================================
 * CE QUE ÇA FAIT
 * ===========================================================================
 * En bas à droite de l'écran (en bas, pleine largeur, sur téléphone), une
 * bande noire cerclée de cyan s'ouvre : à gauche un cartouche « ANNONCES DU
 * JOUR » précédé de l'arc du logo, à droite le message qui ENTRE par la droite,
 * s'immobilise le temps de se lire, puis ressort par la gauche.
 *
 * C'est exactement le geste des bandeaux d'information à la télévision : une
 * seule information à la fois, qui glisse dans son cadre — et non un ruban
 * continu qui traverse l'écran sans qu'on puisse le rattraper.
 *
 * ===========================================================================
 * CE QU'ELLE NE FAIT PAS
 * ===========================================================================
 * Elle n'interroge pas la base : les messages lui sont fournis (même source que
 * le bandeau du header, via `useAnnonces`). Elle ne prend aucune place dans la
 * mise en page (`position: fixed`) et disparaît dès que l'utilisateur a demandé
 * moins d'animation — le message reste alors affiché, simplement immobile.
 */

import { useEffect, useState } from 'react';
import PuceArc from '../features/stadium/PuceArc';
import '../styles/bande-annonces.css';

/** Temps d'affichage d'un message, en millisecondes. */
const DUREE_LISIBLE = 7000;

export default function BandeAnnonces({ messages = [], actif = true }) {
  const [index, setIndex] = useState(0);
  const [reduit, setReduit] = useState(false);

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
    if (!actif || nombre < 2 || reduit) return undefined;
    const t = setInterval(() => setIndex((i) => (i + 1) % nombre), DUREE_LISIBLE);
    return () => clearInterval(t);
  }, [actif, nombre, reduit]);

  if (!actif || nombre === 0) return null;

  const texte = messages[index % nombre];

  return (
    <aside className="ba-bande" aria-label="Annonces du jour">
      <span className="ba-cartouche">
        <PuceArc taille={13} className="ba-cartouche-arc" />
        Annonces du jour
      </span>

      {/* `key` change à chaque message : la feuille d'animation rejoue, donc le
          texte ENTRE réellement par la droite au lieu de glisser en place. */}
      <span className="ba-fenetre">
        <span
          key={`${index}-${texte.slice(0, 8)}`}
          className={`ba-message${reduit ? ' ba-message--fixe' : ''}`}
        >
          {texte}
        </span>
      </span>
    </aside>
  );
}
