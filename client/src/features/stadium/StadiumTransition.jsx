/**
 * StadiumTransition — la couche de déplacement : ballon + plateformes.
 *
 * Séparer cette couche du décor permet de ne redessiner QUE ce qui bouge. Le
 * décor n'est recalculé que si le cadrage change réellement, alors que le
 * ballon est repositionné à chaque image.
 *
 * `--sd-progression` est exposée aux styles : elle sert à faire grossir
 * légèrement la destination pendant le trajet, puis à la faire ressortir à
 * l'arrivée.
 */

import { memo } from 'react';
import StadiumBall from './StadiumBall';
import StadiumDestination from './StadiumDestination';

function StadiumTransition({
  destinations,
  positionBallon,
  progression,
  destinationActive,
  destinationChoisie,
  desactive,
  reduireMouvement,
  onChoisir,
}) {
  return (
    <div
      className="sd-transition"
      data-en-mouvement={progression > 0 && progression < 1 ? 'true' : undefined}
      style={{ '--sd-progression': progression }}
    >
      {/* LES PLOTS SONT UN CALQUE À PART DE LA BALLE.
          Le ballon est le seul élément que l'animation déplace. En le laissant
          dans le même conteneur que les plots, son mouvement et celui de la
          caméra pouvaient entraîner visuellement les titres : les deux couches
          sont donc séparées, et les plots ne sont jamais transformés. */}
      <div className="sd-plots">
        {destinations.map((d) => (
          <StadiumDestination
            key={d.id}
            destination={d}
            actif={destinationActive === d.id}
            selectionne={destinationChoisie === d.id}
            desactive={desactive}
            onChoisir={onChoisir}
          />
        ))}
      </div>

      <div className="sd-ball-calque">
        <StadiumBall
          position={positionBallon}
          progression={progression}
          reduireMouvement={reduireMouvement}
        />
      </div>
    </div>
  );
}

export default memo(StadiumTransition);
