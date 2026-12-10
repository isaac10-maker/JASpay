/**
 * useStadiumCamera — caméra virtuelle du Stadium Experience.
 *
 * ---------------------------------------------------------------------------
 * LE PROBLÈME À RÉSOUDRE
 * ---------------------------------------------------------------------------
 * « Déplacer la caméra » ne veut pas dire « zoomer sur l'image de fond ». Si on
 * ne fait que grossir le décor, l'utilisateur voit une image qui grossit : cela
 * ne donne aucune sensation de poursuite.
 *
 * La caméra est donc un MODÈLE, pas un simple effet :
 *
 *   - elle a une position `centre` (le point du terrain qu'elle regarde) ;
 *   - elle a un niveau de zoom `zoom` ;
 *   - chaque élément de la scène (décor, plateformes, ballon) est projeté à
 *     partir de cette caméra, avec une parallaxe proportionnelle à sa
 *     profondeur.
 *
 * Le décor est posé loin (`z = 0`) et bouge peu ; les plateformes et le ballon
 * sont proches (`z` élevé) et bougent beaucoup. Ce décalage EST la profondeur.
 *
 * ---------------------------------------------------------------------------
 * AUCUNE BOUCLE PERMANENTE
 * ---------------------------------------------------------------------------
 * `requestAnimationFrame` ne tourne QUE pendant un déplacement. Au repos, plus
 * aucune image n'est calculée : la scène est immobile, ce qui évite de chauffer
 * un téléphone pour rien.
 *
 * L'animation est interrompue proprement à chaque nouvelle destination : le
 * `requestAnimationFrame` en cours est annulé avant d'en lancer un autre, et la
 * position de départ est toujours la position RÉELLE du ballon à cet instant
 * (jamais la destination théorique). Un clic rapide ne provoque donc ni saut ni
 * téléportation.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BALL_HOME,
  BALL_HOME_PORTRAIT,
  PLOTS_PORTRAIT,
  PORTRAIT_LAYOUT,
  easeInOutCubic,
  easeOutCubic,
  trouverDestination,
} from './stadium';
import { dureeRoule, positionSurRoute, route as construireRouteNommee } from './stadiumRoutes';

/**
 * `true` quand le rendu est en portrait (même point de rupture que le CSS :
 * 767 px). C'est la seule source de vérité : le CSS et la géométrie doivent
 * basculer ensemble, sinon le ballon viserait une plateforme qui n'est pas là
 * où elle est dessinée.
 *
 * Tout ce qui est SOUS 1024 px en portrait est en PORTRAIT : une tablette
 * 768×1024 n'a pas la même géométrie qu'un écran 1440×900. Un simple seuil à
 * 767 px laissait la tablette utiliser les points d'arrêt du paysage, mesurés
 * pour un rapport 2,19 — d'où des libellés recouverts (mesuré).
 */
export function usePortrait() {
  const [portrait, setPortrait] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(max-width: 1023px) and (orientation: portrait)').matches
      : false
  );
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(max-width: 1023px) and (orientation: portrait)');
    const maj = () => setPortrait(mq.matches);
    maj();
    mq.addEventListener('change', maj);
    return () => mq.removeEventListener('change', maj);
  }, []);
  return portrait;
}

/** Caméra au repos : cadrage large, centré sur le terrain. */
const CAMERA_REPOS = { cx: 50, cy: 52, zoom: 1 };

/**
 * Caméra visée pour une destination : on recadre sur le point d'arrivée et on
 * resserre légèrement. L'ampleur du zoom est volontairement faible (< 1,5) :
 * au-delà, le décor se dégrade et l'effet devient un simple « coup de zoom ».
 */
function cameraPour(destination) {
  // Cadrage volontairement modéré : un zoom trop fort ferait sortir le décor
  // du cadre et donnerait l'impression que l'image « flotte ». Le suivi se lit
  // surtout dans le décalage de parallaxe, pas dans le grossissement.
  return {
    cx: destination.arret.x,
    cy: destination.arret.y - 4,
    zoom: destination.z >= 0.9 ? 1.05 : 1.1,
  };
}

/**
 * Compresse les X d'une destination pour le cadrage portrait.
 * Voir PORTRAIT_LAYOUT dans stadium.js.
 */
function destinationPortrait(destination, portrait) {
  if (!portrait) return destination;
  const disposition = PORTRAIT_LAYOUT[destination.id];
  if (!disposition) return destination;
  // En portrait le bouton est une pastille posée à plat : sa géométrie vient
  // de PLOTS_PORTRAIT (haut-gauche + taille), pas du décor en perspective.
  const plot = PLOTS_PORTRAIT[destination.id];
  return {
    ...destination,
    x: plot ? plot.x : disposition.x,
    y: plot ? plot.y : disposition.y,
    w: plot ? plot.w : destination.w,
    h: plot ? plot.h : destination.h,
    frontal: true,
    arret: disposition.arret,
  };
}

export function useStadiumCamera({ reduireMouvement = false, portrait = false } = {}) {
  // `etat` porte l'état AFFICHÉ : position du ballon, caméra, avancement.
  const [etat, setEtat] = useState({
    ballon: portrait ? { ...BALL_HOME_PORTRAIT } : { ...BALL_HOME },
    camera: { ...CAMERA_REPOS },
    // -1 : aucune animation. Sinon 0 → 1.
    progression: 0,
    destinationId: null,
    // Destination d'OU l'on part : une route dépend de la paire, pas seulement
    // de l'arrivée. Sans cette information, le ballon ne saurait pas quel
    // couloir emprunter pour contourner les plots.
    origineId: 'accueil',
    arrivee: false,
  });

  const frameRef = useRef(null);
  const etatRef = useRef(etat);
  etatRef.current = etat;

  // Nettoyage : aucun requestAnimationFrame ne doit survivre au démontage.
  useEffect(() => () => {
    if (frameRef.current) cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
  }, []);

  const annuler = useCallback(() => {
    if (frameRef.current) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
  }, []);

  /**
   * Déplace le ballon vers une destination.
   *
   * @param {string} id identifiant de la destination
   * @param {(id: string) => void} [auTerme] appelé quand le trajet est terminé
   * @returns {boolean} false si la destination est inconnue
   */
  const allerVers = useCallback(
    (id, auTerme) => {
      const brut = trouverDestination(id);
      if (!brut) return false;
      const destination = destinationPortrait(brut, portrait);

      // Toute animation en cours est arrêtée AVANT de calculer la nouvelle :
      // le point de départ est donc la position réelle du ballon.
      annuler();

      const depart = { ...etatRef.current.ballon };
      const arrivee = { ...destination.arret };
      const camDepart = { ...etatRef.current.camera };
      const camArrivee = cameraPour(destination);

      // Route nommée : elle passe par les couloirs prévus pour cette paire de
      // destinations. Si le ballon a été interrompu en chemin, on garde son
      // origine réelle quand elle est connue, sinon on repart de « accueil ».
      const origine = etatRef.current.origineId || 'accueil';
      const chemin = construireRouteNommee(depart, arrivee, origine, id, portrait);

      // La durée suit la LONGUEUR du chemin : un détour (par exemple
      // « Transactions » → « Retrait », qui contourne « Accueil ») ne doit pas
      // durer deux fois plus longtemps qu'un trajet direct. Bornée entre
      // 1 500 et 2 500 ms, elle reste dans la fourchette du cahier des charges.
      const duree = dureeRoule(chemin.longueur);

      // Mouvement réduit : on va droit au but, sans trajet ni zoom animé.
      if (reduireMouvement) {
        setEtat({
          ballon: arrivee,
          camera: camArrivee,
          progression: 1,
          destinationId: id,
          origineId: id,
          arrivee: true,
        });
        if (auTerme) auTerme(id);
        return true;
      }

      const debut = performance.now();

      const image = (maintenant) => {
        const brut = Math.min((maintenant - debut) / duree, 1);

        const point = positionSurRoute(chemin, brut);
        // La caméra suit avec une inertie légèrement plus longue que le ballon.
        const camT = easeInOutCubic(Math.min((maintenant - debut) / (duree * 1.05), 1));

        setEtat({
          ballon: point,
          camera: {
            cx: camDepart.cx + (camArrivee.cx - camDepart.cx) * camT,
            cy: camDepart.cy + (camArrivee.cy - camDepart.cy) * camT,
            zoom: camDepart.zoom + (camArrivee.zoom - camDepart.zoom) * camT,
          },
          progression: brut,
          destinationId: id,
          origineId: id,
          // L'arrêt est déclaré un peu avant la fin du trajet (easeOutCubic) :
          // le ballon ralentit, puis s'immobilise sans à-coup.
          arrivee: brut >= 0.92,
        });

        if (brut < 1) {
          frameRef.current = requestAnimationFrame(image);
        } else {
          frameRef.current = null;
          if (auTerme) auTerme(id);
        }
      };

      frameRef.current = requestAnimationFrame(image);
      return true;
    },
    [annuler, reduireMouvement, portrait]
  );

  /** Retour à la position d'attente, sans changement de destination. */
  const revenirAuDepot = useCallback(() => {
    annuler();
    setEtat({
      ballon: portrait ? { ...BALL_HOME_PORTRAIT } : { ...BALL_HOME },
      camera: { ...CAMERA_REPOS },
      progression: 0,
      destinationId: null,
      origineId: 'accueil',
      arrivee: false,
    });
  }, [annuler, portrait]);

  return { etat, allerVers, revenirAuDepot, annuler };
}

/**
 * Décalage de parallaxe à appliquer à un calque de profondeur `z`.
 *
 * Renvoie une translation en pourcentage de la scène. Le calque lointain (z=0)
 * ne bouge presque pas ; le calque proche (z=1) suit la caméra. C'est
 * exactement ce que fait une caméra qui suit un objet : l'arrière-plan défile
 * moins vite que le sujet.
 */
export function decalageParallaxe(camera, z) {
  const dx = (50 - camera.cx) * 0.55 * z;
  const dy = (52 - camera.cy) * 0.45 * z;
  return { dx, dy };
}

export { CAMERA_REPOS, cameraPour, easeOutCubic };

/**
 * Positions à afficher pour les plateformes, selon le cadrage courant.
 * Exporté séparément du hook pour que le rendu et l'animation utilisent
 * EXACTEMENT la même géométrie (sinon le ballon viserait un point que la
 * plateforme n'occupe pas).
 */
export function destinationsAffichees(destinations, portrait) {
  return destinations.map((d) => destinationPortrait(d, portrait));
}
