/**
 * StadiumScene — le décor et son cadrage.
 *
 * ---------------------------------------------------------------------------
 * COMMENT LA CAMÉRA AGIT SUR LE DÉCOR
 * ---------------------------------------------------------------------------
 * Le décor est un calque de profondeur 0 : il ne bouge que très peu. On lui
 * applique un léger décalage de parallaxe et un zoom, tous deux dérivés de la
 * caméra — jamais un zoom arbitraire. Les plateformes, plus proches, se
 * déplacent davantage : c'est ce rapport de vitesses qui se lit comme une
 * poursuite.
 *
 * Le décor est aussi RESPONSIVE : deux fichiers sont livrés (paysage 1672×764
 * et portrait 550×764 recadré sur le terrain). Le portrait n'est pas une
 * réduction du paysage : c'est un recadrage distinct, prévu pour le téléphone.
 *
 * Chargement : `loading="eager"` + `fetchPriority="high"` pour le décor (c'est
 * le visuel principal), et `decoding="async"` pour ne pas bloquer le rendu.
 * La version qui n'est pas affichée n'est jamais téléchargée (balise <picture>
 * + media queries).
 */

import { memo, useEffect, useRef, useState } from 'react';
import decorPaysage from '../../assets/images/stadium/stadium-decor.webp';
// Variante 2× pour les écrans à haute densité. C'est le MÊME décor, encodé
// plus fin : le navigateur télécharge l'un OU l'autre, jamais les deux.
import decorPaysage2x from '../../assets/images/stadium/stadium-decor-hd.webp';
import decorPortrait from '../../assets/images/stadium/stadium-decor-portrait.webp';
import { decalageParallaxe, usePortrait } from './useStadiumCamera';
import { DECOR } from './stadium';

const DECOR_LARGEUR = DECOR.width;
const DECOR_HAUTEUR = DECOR.height;

/**
 * Ancre verticale du décor — la même valeur que `object-position` dans
 * stadium.css.
 *
 * 100 % = le décor est calé sur le BAS. Tout le rognage se fait donc dans le
 * ciel, et l'on garde ce qui compte : les socles, le ballon et le slogan gravé
 * (« Plus qu'une plateforme, une équipe avec vous ! »), qui était coupé par le
 * bas de l'écran quand on calait au centre.
 */
const POSITION_Y = 1;

/**
 * Échelle du décor, calculée pour qu'il ne découvre JAMAIS de vide.
 *
 * La caméra décale le décor en sens inverse de la parallaxe ; sans marge, ce
 * décalage fait apparaître une bande noire sur un bord (mesuré à 1440 px :
 * 66 px de vide à droite en arrivant sur « Dépôt », 43 px à gauche en arrivant
 * sur « Mon compte », alors qu'à l'arrêt sur « Accueil » le décor est à
 * l'échelle 1 et ne peut pas se permettre le moindre décalage).
 *
 * La marge nécessaire dépend de la position visée : elle est donc calculée à
 * partir du décalage réel, et non fixée en dur. Le décor sans marge au repos
 * n'est jamais agrandi pour rien.
 */
function echelleDecor(camera, { dx = 0, dy = 0 } = {}) {
  const facteur = 0.18;
  const margeH = Math.abs(dx * facteur) / 100;
  const margeV = Math.abs(dy * facteur) / 100;
  const parZoom = 1 + (camera.zoom - 1) * 0.22;
  // 1 / (1 - 2·marge) : la marge doit rester dans le cadre des deux côtés.
  const parDecalage = Math.max(1 / Math.max(1 - 2 * margeH, 0.5), 1 / Math.max(1 - 2 * margeV, 0.5));
  return Math.max(parZoom, parDecalage);
}

/**
 * Échelle qui fait COUVRIR l'écran par le décor, sans jamais le rogner sur les
 * côtés où se trouvent les plateformes.
 *
 * Sur un écran plus haut que le décor (16:9 contre 2,19:1), le décor laissait
 * des bandes en haut et en bas. On l'agrandit donc juste assez pour couvrir la
 * hauteur, et on recadre sur le TERRAIN : les plots restent alignés sur leurs
 * socles, et l'on ne perd que du ciel et du premier plan — jamais un plot.
 */
function echelleCouverture(scene) {
  if (!scene || !scene.width || !scene.height) return 1;
  const ratioDecor = DECOR_LARGEUR / DECOR_HAUTEUR;
  const ratioScene = scene.width / scene.height;
  // scene plus haute que le decor -> il faut agrandir
  return ratioScene < ratioDecor ? ratioDecor / ratioScene : 1;
}

/**
 * LE CADRE — le rectangle où le décor est RÉELLEMENT dessiné.
 *
 * Le décor est en `object-fit: contain` : il n'est jamais rogné, donc sur un
 * écran plus large que lui (2,19:1) il reste deux bandes sur les côtés. Les
 * plots, eux, étaient positionnés en pourcentage de la SCÈNE — donc de l'écran
 * entier. Résultat sur un portable 16:9 : « Dépôt » et « Mon compte » se
 * retrouvaient posés dans la bande, à côté de l'image, coupés en deux.
 *
 * La scène des plots devient donc ce cadre : leur 0 % est le bord gauche de
 * l'IMAGE, leur 100 % son bord droit. Ils reposent toujours exactement sur
 * leurs socles peints, quelle que soit la forme de l'écran.
 *
 * Sur un écran plus haut que le décor, le cadre reste la scène entière (le
 * décor est agrandi pour couvrir la hauteur) : comportement inchangé.
 */
/**
 * LE CADRE — le rectangle où le décor est RÉELLEMENT dessiné à l'écran.
 *
 * Le décor est en `object-fit: cover` : il remplit la scène, donc il n'y a
 * plus aucune bande latérale. En contrepartie, l'image déborde dans un sens
 * (elle est plus « haute » que l'écran 16:9 d'un portable) et cette partie est
 * rognée. Ce rognage est pris dans le CIEL, jamais dans le terrain : voir
 * `object-position` (92 %).
 *
 * Les plots doivent rester posés sur leurs socles peints. Ils sont donc placés
 * dans CE rectangle — l'image affichée — et non dans la scène : un plot à
 * 5,81 % est à 5,81 % de l'image, même si celle-ci dépasse de l'écran.
 */
function cadreDuDecor(scene, portrait) {
  if (!scene || !scene.width || !scene.height) return null;
  if (portrait) return { left: 0, top: 0, width: scene.width, height: scene.height };
  const ratioDecor = DECOR_LARGEUR / DECOR_HAUTEUR;
  // Même règle que `object-fit: cover` : on prend le plus grand facteur.
  const largeurImage = Math.max(scene.width, scene.height * ratioDecor);
  const hauteurImage = largeurImage / ratioDecor;
  return {
    left: (scene.width - largeurImage) / 2,
    // Même règle que `object-position: center bottom`.
    top: (scene.height - hauteurImage) * POSITION_Y,
    width: largeurImage,
    height: hauteurImage,
  };
}

function StadiumScene({ camera, simplifie = false, children }) {
  const { dx, dy } = decalageParallaxe(camera, 1);
  const portrait = usePortrait();
  // Mesure de la scène : sert à calculer de combien agrandir le décor pour
  // qu'il couvre l'écran. Recalculé au changement de taille, jamais en boucle.
  const sceneRef = useRef(null);
  const [echelleEcran, setEchelleEcran] = useState(1);
  // Rectangle du décor dessiné : c'est lui qui devient la scène des plots.
  const [cadre, setCadre] = useState(null);
  useEffect(() => {
    if (typeof window === 'undefined' || !sceneRef.current) return undefined;
    const mesurer = () => {
      const r = sceneRef.current?.getBoundingClientRect();
      setEchelleEcran(echelleCouverture(r));
      setCadre(cadreDuDecor(r, portrait));
    };
    mesurer();
    const obs = new ResizeObserver(mesurer);
    obs.observe(sceneRef.current);
    return () => obs.disconnect();
  }, [portrait]);
  // Le ballon n'apparaît qu'une fois le décor posé : sinon il flotte sur du
  // noir pendant le chargement de l'image.
  const [decorCharge, setDecorCharge] = useState(false);

  /**
   * FILET DE SÉCURITÉ — le contenu ne doit JAMAIS rester invisible.
   *
   * En portrait, il n'y a plus d'image de décor à attendre : le fond est en
   * CSS. Le contenu attendait donc un `onLoad` qui ne venait jamais, et
   * restait à `opacity: 0`. Sur un vrai téléphone, cela donnait exactement ce
   * que le propriétaire a décrit : « l'écran d'accueil avec le fond, mais pas
   * la configuration, le ballon et les boutons ».
   *
   * Deux garanties, indépendantes l'une de l'autre :
   *   1. en portrait, le contenu est marqué prêt immédiatement ;
   *   2. dans tous les cas, un délai de 1,2 s le rend visible même si l'image
   *      échoue, traîne ou si l'évènement `load` n'est jamais reçu.
   * Le pire résultat possible est un contenu affiché sans décor — jamais une
   * page vide et muette.
   */
  const [delaiEcoule, setDelaiEcoule] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setDelaiEcoule(true), 1200);
    return () => clearTimeout(t);
  }, []);
  const contenuPret = portrait || decorCharge || simplifie || delaiEcoule;

  // Le décor est le calque le plus lointain : il suit la caméra à 18 %.
  // Ce décalage reste actif même en mode simplifié : c'est un simple
  // `transform`, pris en charge par le compositeur, donc peu coûteux — et sans
  // lui, la caméra ne se lit plus du tout.
  const styleDecor = {
    // `--sd-echelle-ecran` est exposée au CSS : c'est elle qui comble les
    // bandes. Le recadrage vertical (54 %) garde le terrain au centre.
    '--sd-echelle-ecran': echelleEcran,
    transform: `translate3d(${dx * 0.18}%, ${dy * 0.18}%, 0) scale(${echelleDecor(camera, { dx, dy })})`,
  };

  return (
    <div
      className="sd-scene"
      data-simplifie={simplifie || undefined}
      data-portrait={portrait || undefined}
      ref={sceneRef}
    >
      {/* Fond cinéma : la MÊME image, agrandie et floutée, comble les bandes
          laissées par le cadrage. Ce n'est ni du noir, ni une autre image : le
          décor reste visible jusqu'aux bords, la composition garde son
          intégralité (aucune plateforme rognée).
          Il est TOUJOURS rendu : sans lui, les bandes laissées par le cadrage
          seraient noires. En mode simplifié il perd seulement son flou, qui
          est l'effet le plus coûteux — le simple assombrissement suffit. */}
      {/* En portrait il n'y a pas de décor en perspective à combler : ce
          calque flouté ne servirait à rien et pèserait 240 Ko sur le forfait
          mobile. Il n'est donc chargé qu'en mode scène. */}

      {/* EN PORTRAIT, PAS DE DÉCOR EN PERSPECTIVE.
          Le décor est une image en perspective vue de face, dessinée pour un
          écran large. Recadrée sur 550 px de large, elle grossit tellement que
          les plots peints ne coïncident plus avec les boutons posés dessus :
          à l'écran, les libellés semblent se superposer les uns aux autres.
          C'est exactement ce que le propriétaire a signalé sur téléphone.

          On affiche donc, en portrait, la PELOUSE À PLAT (la même image que le
          fond des pages, non assombrie) et les cinq destinations disposées en
          grille lisible (voir PORTRAIT_LAYOUT). Bonus : la vue portrait du
          décor, qui pèse 111 Ko, n'est plus téléchargée sur mobile — c'est
          autant de gagné pour le temps de chargement. */}
      {/* LE DÉCOR EST LÉGÈREMENT AGRANDI (4 %) POUR QUE SES BORDS SORTENT DE
          L'ÉCRAN. C'est le prix de la continuité : sans cette marge, le décor
          en `contain` laissait deux bandes sur les côtés, que le propriétaire
          ne veut plus voir — ni floues, ni assombries. Les 4 % sont pris sur le
          ciel et l'herbe du premier plan : mesuré, aucun socle n'est rogné
          (le plus excentré commence à 5,8 % de l'image).
          Les plots restent positionnés dans `.sd-cadre`, c'est-à-dire dans
          l'image RÉELLEMENT affichée : ils ne bougent donc pas d'un pixel. */}
      {!portrait && (
      <div className="sd-decor-zoom" aria-hidden="true">
      <picture>
        {/* Le décor change de FICHIER selon le cadrage : en portrait c'est un
            recadrage dédié (550×764), pas le paysage réduit. Le choix suit
            exactement le point de rupture du CSS (767 px). */}
        <source media="(max-width: 1023px) and (orientation: portrait)" srcSet={decorPortrait} />
        {/* `srcSet` + `sizes` : un portable 1440 px reçoit le fichier 1376 px,
            un écran Retina reçoit le 2752 px. Le décor n'est donc jamais
            agrandi artificiellement au-delà de sa définition. */}
        <img
          className="sd-decor"
          src={decorPaysage}
          srcSet={`${decorPaysage} 1376w, ${decorPaysage2x} 2752w`}
          sizes="100vw"
          alt=""
          aria-hidden="true"
          style={styleDecor}
          onLoad={() => setDecorCharge(true)}
          loading="eager"
          fetchpriority="high"
          decoding="async"
          draggable="false"
        />
      </picture>
      </div>
      )}

      {/* Voile : garantit le contraste des textes qui passent par-dessus,
          quelle que soit la zone du décor. Très léger en haut, plus dense
          vers le bas où se trouve la navigation. */}
      <div className="sd-voile" aria-hidden="true" />

      <div
        className="sd-contenu"
        data-pret={contenuPret ? 'true' : undefined}
        style={cadre ? {
          '--sd-cadre-left': `${cadre.left}px`,
          '--sd-cadre-top': `${cadre.top}px`,
          '--sd-cadre-width': `${cadre.width}px`,
          '--sd-cadre-height': `${cadre.height}px`,
        } : undefined}
      >
        {children}
      </div>
    </div>
  );
}

export default memo(StadiumScene);
