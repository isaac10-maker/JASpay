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
import { useTransactionNotifications } from '../../hooks/useTransactionNotifications';
import { useAuth } from '../../context/AuthContext';
import StadiumHud from './StadiumHud';
import StadiumBandeaux from './StadiumBandeaux';
import StadiumTitre from './StadiumTitre';
import StadiumZoom from './StadiumZoom';
import { destinationsAffichees, usePortrait, useStadiumCamera } from './useStadiumCamera';
import { useMobile } from '../../hooks/useMobile';
import AccueilMobile from '../mobile/AccueilMobile';
import MobileShell from '../../components/MobileShell';
import '../../styles/mobile-shell.css';
import '../../styles/accueil-mobile.css';
import { DESTINATIONS, TIMING, trouverDestination } from './stadium';
import './stadium.css';

export default function StadiumAccueil() {
  // Les comptes administrateur ont une entrée de plus dans la barre du bas.
  // On lit les rôles déjà chargés par AuthContext : aucune requête ajoutée.
  const { user, userRoles = [] } = useAuth();
  const estAdmin = userRoles.includes('admin') || userRoles.includes('super_admin');

  const navigate = useNavigate();

  // Destination que le ballon occupe visuellement. Elle suit le trajet.
  const [destinationCourante, setDestinationCourante] = useState('accueil');
  const [enMouvement, setEnMouvement] = useState(false);

  const [reduireMouvement, setReduireMouvement] = useState(false);
  // Destination dont l'icône est en cours de zoom d'ouverture (null = aucun).
  const [zoom, setZoom] = useState(null);
  const [simplifie, setSimplifie] = useState(false);

  const mobile = useMobile();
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

  /* Retours de dépôt et de retrait en temps réel.
     C'est le MÊME abonnement que celui de la page Transactions (Realtime sur
     `transactions`, cloisonné par les politiques RLS existantes) : aucune
     requête nouvelle, aucun droit élargi. Le panneau de la cloche se contente
     de mettre en forme et d'annoncer ce que le hook reçoit déjà. */
  const { notifications: retoursOperations } = useTransactionNotifications({
    portee: 'utilisateur',
    userId: user?.id || null,
  });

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

  /* SOUS 1024 px : COMPOSITION MOBILE, SANS BALLE NI CAMÉRA.
     Le décor en perspective, les socles peints et la trajectoire du ballon ne
     peuvent pas tenir sur 390 px sans que les textes se chevauchent. On monte
     donc `AccueilMobile` — mêmes destinations, mêmes routes protégées, mêmes
     images, mais une mise en page conçue pour le pouce.
     Le crochet est appelé AVANT tout retour anticipé : les crochets de ce
     composant restent ainsi toujours dans le même ordre. */
  if (mobile) {
    return (
      <MobileShell>
        <AccueilMobile destinationCourante="/" />
      </MobileShell>
    );
  }

  return (
    <div
      className="sd-racine"
      data-simplifie={simplifie || undefined}
      data-mouvement-reduit={animationReduite || undefined}
    >
      {/* LA BARRE D'ONGLETS EST EN HAUT, AU-DESSUS DE LA SCÈNE.
          Elle sort du cadre de la scène : elle ne peut donc recouvrir aucun
          plot, et les plots ne peuvent pas lui voler de clic. C'est aussi ce
          qui la met en tête de page, comme sur la maquette de référence. */}
      <StadiumNavigation
        destinationCourante={destinationCourante}
        onChoisir={choisir}
        visible={animationReduite}
        avecAdministration={estAdmin}
        notifications={retoursOperations}
        prenom={user?.user_metadata?.full_name?.split(' ')[0]}
        nomComplet={user?.user_metadata?.full_name}
      />

      <StadiumScene camera={etat.camera} simplifie={simplifie}>
        {/* Plus de badge « prototype » ni de cases de réglage : nous sommes
            dans l'application réelle. Les préférences restent respectées via
            le système (prefers-reduced-motion) et la détection de puissance. */}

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

        {/* « Bienvenue sur JASpay » : le bloc était peint dans l'ancien décor et
            a disparu lors de la recomposition de l'image. Il est reconstruit
            ici, sous le header, dans la couche fixe : net à toute résolution et
            strictement immobile. */}
        <StadiumTitre />

        {/* Les deux cartes du bas de terrain, sorties du décor pour être
            nettes à toutes les tailles et rendre le bouton d'aide cliquable. */}
        <StadiumBandeaux />

        {/* LA PASTILLE « Destination : … » EST RETIRÉE du décor (demande du
            propriétaire). L'information reste ANNONCÉE aux lecteurs d'écran :
            c'est un `role="status"`, invisible à l'œil mais toujours lu. Rien
            n'est perdu en accessibilité, seulement un élément visuel en trop. */}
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

    </div>
  );
}
