/**
 * StadiumLab — route de laboratoire du Stadium Experience.
 *
 * Cette route n'existe qu'en développement et en prévisualisation
 * (`import.meta.env.PROD` vaut false). En production, App.jsx ne la monte pas :
 * l'écran d'accueil réel n'est pas modifié.
 *
 * Elle est volontairement très mince : tout le prototype vit dans
 * StadiumExperience, pour que l'intégration future n'ait qu'à monter ce
 * composant à l'endroit voulu.
 */

import StadiumExperience from './StadiumExperience';

export default function StadiumLab() {
  return <StadiumExperience />;
}
