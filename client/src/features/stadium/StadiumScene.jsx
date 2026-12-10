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

function StadiumScene({ camera, simplifie = false, children }) {
  const { dx, dy } = decalageParallaxe(camera, 1);
  const portrait = usePortrait();
  // Mesure de la scène : sert à calculer de combien agrandir le décor pour
  // qu'il couvre l'écran. Recalculé au changement de taille, jamais en boucle.
  const sceneRef = useRef(null);
  const [echelleEcran, setEchelleEcran] = useState(1);
  useEffect(() => {
    if (typeof window === 'undefined' || !sceneRef.current) return undefined;
    const mesurer = () => setEchelleEcran(echelleCouverture(sceneRef.current?.getBoundingClientRect()));
    mesurer();
    const obs = new ResizeObserver(mesurer);
    obs.observe(sceneRef.current);
    return () => obs.disconnect();
  }, []);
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
      {!portrait && (
        <img
          className="sd-decor-fond"
          data-simplifie={simplifie || undefined}
          src={decorPaysage}
          alt=""
          aria-hidden="true"
          draggable="false"
        />
      )}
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
      {!portrait && (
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
      )}

      {/* Voile : garantit le contraste des textes qui passent par-dessus,
          quelle que soit la zone du décor. Très léger en haut, plus dense
          vers le bas où se trouve la navigation. */}
      <div className="sd-voile" aria-hidden="true" />

      <div className="sd-contenu" data-pret={contenuPret ? 'true' : undefined}>
        {children}
      </div>
    </div>
  );
}

export default memo(StadiumScene);
