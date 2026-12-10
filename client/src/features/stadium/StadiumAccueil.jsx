/**
 * StadiumAccueil — PHASE 3 : le Stadium Experience devient l'accueil réel.
 *
 * ===========================================================================
 * CE QUI CHANGE PAR RAPPORT AU PROTOTYPE (phase 1)
 * ===========================================================================
 * En phase 1, le ballon roule, s'arrête, puis un panneau « vue de démonstration »
 * s'ouvre : l'utilisateur doit cliquer une seconde fois sur « Ouvrir l'écran
 * réel ». C'était voulu — un prototype ne devait rien déclencher.
 *
 * Ici, l'arrivée du ballon EST la navigation : le trajet se termine, la route
 * réelle s'ouvre. Une seule action de l'utilisateur, comme n'importe quel menu,
 * mais l'expérience immersive reste entière.
 *
 * ===========================================================================
 * CE QUI N'EST PAS TOUCHÉ
 * ===========================================================================
 * - `StadiumExperience.jsx` reste intact : c'est l'écran de revue visuelle,
 *   référencé par les captures et la vidéo du dossier `docs/`. Le modifier
 *   aurait invalidé ces preuves.
 * - Aucun appel Supabase, aucune Edge Function, aucune migration, aucun RLS.
 * - Le laboratoire `/stadium-lab` continue de fonctionner comme avant.
 *
 * ===========================================================================
 * SÉCURITÉ DE LA NAVIGATION
 * ===========================================================================
 * Les cinq destinations pointent vers des routes DÉJÀ protégées par
 * `<ProtectedRoute>` dans App.jsx. Ce composant est monté à l'intérieur de
 * cette garde : un visiteur non connecté n'atteint jamais cet écran, et une
 * navigation vers /depot reste soumise au contrôle d'authentification.
 * Aucune protection n'est contournée ni affaiblie.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import StadiumScene from './StadiumScene';
import StadiumTransition from './StadiumTransition';
import StadiumNavigation from './StadiumNavigation';
import { useAuth } from '../../context/AuthContext';
import StadiumHud from './StadiumHud';
import StadiumZoom from './StadiumZoom';
import { destinationsAffichees, usePortrait, useStadiumCamera } from './useStadiumCamera';
import { DESTINATIONS, TIMING, trouverDestination } from './stadium';
import './stadium.css';

export default function StadiumAccueil() {
  // Les comptes administrateur ont une entrée de plus dans la barre du bas.
  // On lit les rôles déjà chargés par AuthContext : aucune requête ajoutée.
  const { userRoles = [] } = useAuth();
  const estAdmin = userRoles.includes('admin') || userRoles.includes('super_admin');

  const navigate = useNavigate();

  // Destination que le ballon occupe visuellement. Elle suit le trajet.
  const [destinationCourante, setDestinationCourante] = useState('accueil');
  const [enMouvement, setEnMouvement] = useState(false);

  const [reduireMouvement, setReduireMouvement] = useState(false);
  // Destination dont l'icône est en cours de zoom d'ouverture (null = aucun).
  const [zoom, setZoom] = useState(null);
  const [simplifie, setSimplifie] = useState(false);

  const portrait = usePortrait();
  const animationReduite = reduireMouvement;

  const { etat, allerVers } = useStadiumCamera({
    reduireMouvement: animationReduite,
    portrait,
  });

  const ouvertureRef = useRef(null);
  // Garde de démontage : la navigation démonte ce composant. Tout minuteur
  // encore vivant écrirait dans un composant disparu — React le signale.
  const monteRef = useRef(true);

  // Géométrie réellement affichée : la MÊME que celle utilisée par le ballon,
  // recalculée uniquement au changement d'orientation.
  const destinations = useMemo(() => destinationsAffichees(DESTINATIONS, portrait), [portrait]);

  // Préférence système : écoutée, jamais imposée.
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduireMouvement(mq.matches);
    const surChangement = (e) => setReduireMouvement(e.matches);
    mq.addEventListener('change', surChangement);
    return () => mq.removeEventListener('change', surChangement);
  }, []);

  // Appareil peu puissant : on retire les effets coûteux, jamais le trajet.
  useEffect(() => {
    if (typeof navigator === 'undefined') return;
    const coeurs = navigator.hardwareConcurrency;
    if (typeof coeurs === 'number' && coeurs <= 2) setSimplifie(true);
  }, []);

  useEffect(() => {
    monteRef.current = true;
    return () => {
      monteRef.current = false;
      if (ouvertureRef.current) clearTimeout(ouvertureRef.current);
    };
  }, []);

  /**
   * Choix d'une destination : le ballon roule, PUIS la route s'ouvre.
   *
   * Cas particulier de l'accueil : s'y rendre ne navigue nulle part. On y
   * revient visuellement, sans recharger une page qui est déjà celle-ci.
   */
  const choisir = useCallback(
    (id) => {
      const destination = trouverDestination(id);
      if (!destination) return;
      if (enMouvement) return;

      // L'accueil n'est pas une destination : c'est le point de repos.
      if (id === 'accueil') {
        if (destinationCourante === 'accueil') return;
        setEnMouvement(true);
        const lance = allerVers('accueil', () => {
          if (!monteRef.current) return;
          setDestinationCourante('accueil');
          setEnMouvement(false);
        });
        if (!lance) setEnMouvement(false);
        return;
      }

      setEnMouvement(true);

      const lance = allerVers(id, () => {
        if (!monteRef.current) return;
        setDestinationCourante(id);
        // L'ARRIVÉE DÉCLENCHE L'ENTRÉE, ET L'ENTRÉE EST LA NAVIGATION.
        // L'icône de la plateforme grandit jusqu'à emplir l'écran, puis la
        // route réelle s'ouvre (voir StadiumZoom). Naviguer ici, tout de
        // suite, ferait disparaître la scène au milieu du mouvement.
        setZoom(destination);
      });

      if (!lance) {
        setEnMouvement(false);
        return;
      }

      // Filet de sécurité : si l'animation est interrompue (onglet en
      // arrière-plan), le verrou ne doit pas rester bloqué.
      if (ouvertureRef.current) clearTimeout(ouvertureRef.current);
      ouvertureRef.current = setTimeout(() => {
        if (monteRef.current) setEnMouvement(false);
      }, TIMING.open + 1600);
    },
    [allerVers, enMouvement, destinationCourante, navigate]
  );

  const destinationCouranteObj = trouverDestination(destinationCourante);

  return (
    <div
      className="sd-racine"
      data-simplifie={simplifie || undefined}
      data-mouvement-reduit={animationReduite || undefined}
    >
      <StadiumScene camera={etat.camera} simplifie={simplifie}>
        {/* LE TABLEAU D'AFFICHAGE DU STADE.
            Le titre ne fait plus partie de l'image : il est ici, en HTML, dans
            un panneau qui imite l'écran géant d'un stade (cadre sombre, grille
            de diodes, halo). Il occupe exactement la place qu'occupait le titre
            dans le décor — en haut au centre, dans les tribunes — donc rien ne
            se déplace.
            Avantage au passage : un texte dans une image n'est pas lu par un
            lecteur d'écran ; ici, le <h1> est un vrai titre. */}
        <div className="sd-ecran">
          <div className="sd-ecran-cadre">
            <h1 className="sd-ecran-titre">
              <span className="sd-ecran-sur">Bienvenue sur</span>
              <span className="sd-ecran-marque">
                JAS<span className="sd-ecran-pay">pay</span>
              </span>
            </h1>
            <p className="sd-ecran-slogan">
              Votre partenaire de confiance
              <br />
              pour toutes vos transactions
            </p>
            <span className="sd-ecran-trait" aria-hidden="true" />
          </div>
        </div>

        {/* Plus de badge « prototype » ni de cases de réglage : nous sommes
            dans l'application réelle. Les préférences restent respectées via
            le système (prefers-reduced-motion) et la détection de puissance. */}

        {/* LE BANDEAU DÉFILANT DU BORD DE TERRAIN.
            Les panneaux lumineux existent déjà dans le décor ; ce ruban les
            prolonge avec les noms des partenaires, comme sur un vrai stade.
            Il est en `aria-hidden` et se fige si `prefers-reduced-motion` est
            actif : c'est un décor, il ne doit ni parler ni s'imposer. */}
        <div className="sd-bandeau" aria-hidden="true">
          <div className="sd-bandeau-piste">
            {[0, 1].map((copie) => (
              <span className="sd-bandeau-serie" key={copie}>
                <span>JASpay</span><i>◆</i>
                <span>1xBet</span><i>◆</i>
                <span>Melbet</span><i>◆</i>
                <span>1win</span><i>◆</i>
                <span>JASpay</span><i>◆</i>
                <span>Premier Bet</span><i>◆</i>
              </span>
            ))}
          </div>
        </div>

        <StadiumTransition
          destinations={destinations}
          positionBallon={etat.ballon}
          progression={etat.progression}
          destinationActive={etat.destinationId}
          destinationChoisie={destinationCourante}
          desactive={enMouvement}
          reduireMouvement={animationReduite}
          onChoisir={choisir}
        />

        {/* Repères du stade : logo, compte, arguments. Purement visuels, aucun
            appel réseau — le prénom viendra du contexte d'authentification le
            jour où le propriétaire le souhaitera. */}
        <StadiumHud />

        {/* Les deux arguments, en TEXTE et non plus dans l'image : le
            propriétaire veut garder le contenu mais retirer les encadrés.
            Placés sur la ligne du bas, sous les socles. */}
        <div className="sd-bas">
          <div className="sd-bas-bloc">
            <svg className="sd-bas-icone" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 3.2 5 6v5.4c0 4.2 2.9 7.6 7 9.4 4.1-1.8 7-5.2 7-9.4V6l-7-2.8Z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="m9 12 2.2 2.2L15.4 10" />
            </svg>
            <span>
              <span className="sd-bas-titre">Sécurisé &amp; Fiable</span>
              <span className="sd-bas-detail">Vos transactions sont protégées</span>
            </span>
          </div>

          <div className="sd-bas-bloc">
            <svg className="sd-bas-icone" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12a7.5 7.5 0 0 1 15 0v4.5a2.5 2.5 0 0 1-2.5 2.5h-1.5" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12v3.5a1.5 1.5 0 0 0 1.5 1.5h1V12h-2.5Zm15 0v3.5a1.5 1.5 0 0 1-1.5 1.5h-1V12h2.5Z" />
            </svg>
            <span>
              <span className="sd-bas-titre">Besoin d&apos;aide ?</span>
              <span className="sd-bas-detail">Contactez notre support</span>
            </span>
          </div>
        </div>

        {/* LA PASTILLE « Destination : … » EST RETIRÉE (demande du
            propriétaire : elle faisait doublon avec la mise en évidence de la
            plateforme, et chevauchait la carte de gauche).
            L'information reste ANNONCÉE aux lecteurs d'écran : c'est un
            `role="status"`, masqué à l'œil mais toujours lu. On ne perd donc
            rien en accessibilité, seulement un élément visuel superflu. */}
        <div className="sd-etat sd-etat--lecteur" role="status" aria-live="polite">
          {enMouvement
            ? `Déplacement vers ${trouverDestination(etat.destinationId)?.label || '…'}`
            : `Destination : ${destinationCouranteObj?.label || 'Accueil'}`}
        </div>
      </StadiumScene>

      {/* Entrée dans la page : l'icône de la plateforme emplit l'écran, puis
          `onTermine` ouvre la route réelle. Aucun blocage possible : le
          composant navigue lui-même si l'animation ne se déclenche pas. */}
      {zoom && (
        <StadiumZoom
          destination={zoom}
          reduireMouvement={animationReduite}
          onTermine={() => {
            if (!monteRef.current) return;
            navigate(zoom.route);
          }}
        />
      )}

      <StadiumNavigation
        destinationCourante={destinationCourante}
        onChoisir={choisir}
        visible={animationReduite}
        avecAdministration={estAdmin}
      />
    </div>
  );
}
