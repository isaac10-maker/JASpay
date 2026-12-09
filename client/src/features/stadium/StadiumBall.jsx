/**
 * StadiumBall — le ballon, élément INDÉPENDANT du décor.
 *
 * Le ballon du PNG a été découpé (stadium-ball.webp, 238 × 238, transparence
 * réelle) : il n'est pas peint dans l'image de fond. Il est donc libre de se
 * déplacer, de grossir en approchant et de tourner pendant le roulé.
 *
 * ---------------------------------------------------------------------------
 * CE QUI DONNE LE VOLUME
 * ---------------------------------------------------------------------------
 * Une image plaquée sur un décor plat se lit comme une vignette. Trois choses
 * ont été ajoutées pour qu'elle se lise comme une SPHÈRE :
 *
 *   1. l'OMBRE AU SOL est décalée vers la gauche — la lumière du stade vient de
 *      la droite — et s'écrase en ellipse. Plus le ballon est loin (haut dans
 *      l'image), plus l'ombre est large, pâle et éloignée : c'est ce décalage
 *      qui porte la profondeur ;
 *   2. la rotation est CUMULÉE sur la distance parcourue, pas sur le temps : le
 *      ballon s'arrête de tourner quand il s'arrête, comme une vraie balle ;
 *   3. une traînée lumineuse très discrète n'apparaît QUE pendant le roulé, et
 *      s'éteint aux deux extrémités du trajet.
 */

import { memo, useEffect, useRef } from 'react';
import ballonSrc from '../../assets/images/stadium/stadium-ball.webp';
import { echelleBallon, clamp, lerp } from './stadium';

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
      // Le signe suit le sens du roulé : vers la droite, le ballon tourne dans
      // le sens horaire ; vers la gauche, dans l'autre sens.
      rotationRef.current += dx * 9 + dy * 5;
    }
    precedenteRef.current = position;
  }, [position]);

  const echelle = echelleBallon(position.y);

  // Profondeur 0 (très loin, en haut) → 1 (premier plan, en bas).
  const profondeur = clamp((position.y - 42) / 34, 0, 1);

  // Loin : ombre large, pâle, projetée loin devant. Proche : ombre serrée et
  // sombre. C'est un rapport physique simple, pas un effet décoratif.
  const ombreOpacite = lerp(0.55, 1, profondeur);
  const ombreLargeur = lerp(1.25, 0.9, profondeur);

  // Traînée : nulle au départ et à l'arrivée, maximale à mi-parcours.
  const trainee = reduireMouvement ? 0 : Math.sin(Math.PI * clamp(progression, 0, 1)) * 0.45;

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
        '--sd-ombre-opacite': ombreOpacite,
        '--sd-ombre-largeur': ombreLargeur,
        '--sd-trainee': trainee,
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
      <span className="sd-ball-trainee" />
      <span className="sd-ball-shadow" />
    </div>
  );
}

export default memo(StadiumBall);
