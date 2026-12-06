/**
 * StadiumBall — le ballon, élément INDÉPENDANT du décor.
 *
 * Le ballon du PNG a été découpé (stadium-ball.webp, 238 × 238, transparence
 * réelle) : il n'est pas peint dans l'image de fond. Il est donc libre de se
 * déplacer, de grossir en approchant et de tourner pendant le roulé.
 *
 * Trois éléments le composent :
 *   - l'image du ballon, qui tourne (rotation proportionnelle à la distance
 *     parcourue, comme une vraie balle qui roule) ;
 *   - une ombre au sol, séparée, qui reste plaquée sur l'herbe ;
 *   - le tout dans un conteneur positionné en pourcentage de la scène.
 *
 * Le ballon ne passe jamais DEVANT un libellé : sa position d'arrivée est
 * toujours choisie à côté de la plateforme (voir `arret` dans stadium.js) et
 * son empilement (z-index) est inférieur à celui des libellés.
 */

import { memo, useEffect, useRef } from 'react';
import ballonSrc from '../../assets/images/stadium/stadium-ball.webp';
import { echelleBallon } from './stadium';

function StadiumBall({ position, progression = 0, reduireMouvement = false }) {
  const rotationRef = useRef(0);
  const precedenteRef = useRef(position);

  // La rotation est CUMULÉE : elle dépend du chemin parcouru, pas du temps.
  // Un ballon qui s'arrête ne continue donc pas à tourner sur place.
  useEffect(() => {
    const p = precedenteRef.current;
    const dx = position.x - p.x;
    const dy = position.y - p.y;
    const distance = Math.hypot(dx, dy);
    if (distance > 0.01) {
      rotationRef.current += dx * 9 + dy * 5;
    }
    precedenteRef.current = position;
  }, [position]);

  const echelle = echelleBallon(position.y);

  return (
    <div
      className="sd-ball"
      style={{
        left: `${position.x}%`,
        top: `${position.y}%`,
        '--sd-ball-scale': echelle,
        // Le ballon s'aplatit très légèrement quand il accélère : une balle
        // freinée puis relancée ne reste jamais parfaitement ronde.
        '--sd-ball-rotation': reduireMouvement ? '0deg' : `${rotationRef.current}deg`,
        '--sd-ball-progression': progression,
      }}
      aria-hidden="true"
    >
      <img
        src={ballonSrc}
        alt=""
        className="sd-ball-img"
        width="238"
        height="238"
        draggable="false"
        decoding="async"
      />
      <span className="sd-ball-shadow" />
    </div>
  );
}

export default memo(StadiumBall);
