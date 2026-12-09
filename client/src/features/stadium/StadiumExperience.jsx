/**
 * StadiumExperience — prototype immersif 2.5D de navigation JASpay.
 *
 * ===========================================================================
 * CE QUE FAIT CE COMPOSANT
 * ===========================================================================
 * L'utilisateur ne clique pas un onglet : il choisit une plateforme dans un
 * stade. Un ballon roule jusqu'à elle, la caméra le suit, puis le contenu
 * s'ouvre.
 *
 * ===========================================================================
 * CE QUE CE COMPOSANT NE FAIT PAS
 * ===========================================================================
 * Aucun appel réseau. Aucune donnée financière. Aucun accès Supabase. Aucune
 * modification des Edge Functions, des tables, des migrations ou des règles
 * RLS. Ce prototype est monté sur une route de laboratoire
 * (`/stadium-lab`) et ne remplace aucun écran existant.
 *
 * Les vues affichées après un déplacement sont des VUES DE DÉMONSTRATION
 * explicitement étiquetées : elles ne contiennent aucun faux solde, aucune
 * fausse transaction, aucune information financière inventée.
 *
 * ===========================================================================
 * INTÉGRATION FUTURE AVEC REACT ROUTER
 * ===========================================================================
 * Chaque destination porte déjà sa vraie route (`route` dans stadium.js).
 * Le passage à l'application réelle consistera à appeler `navigate(route)`
 * dans `ouvrirContenu` au lieu d'afficher le panneau de démonstration.
 * La navigation est donc préparée, pas simulée à moitié.
 *
 * ===========================================================================
 * ANNULATION ET CLICS RÉPÉTÉS
 * ===========================================================================
 * `useStadiumCamera` annule systématiquement le `requestAnimationFrame` en
 * cours avant d'en démarrer un autre. Un clic pendant un déplacement repart
 * donc de la position RÉELLE du ballon : pas de téléportation, pas de
 * transition concurrente. Un verrou (`enMouvement`) empêche en plus les
 * doubles envois le temps de l'ouverture du contenu.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import StadiumScene from './StadiumScene';
import StadiumTransition from './StadiumTransition';
import StadiumNavigation from './StadiumNavigation';
import { destinationsAffichees, usePortrait, useStadiumCamera } from './useStadiumCamera';
import { DESTINATIONS, TIMING, trouverDestination } from './stadium';
import './stadium.css';

/* -------------------------------------------------------------------------
 * Vues de démonstration
 * Chaque destination a une description honnête de ce qu'elle contiendra.
 * Aucun montant, aucun solde, aucune transaction : seulement la promesse
 * fonctionnelle de l'écran correspondant.
 * ---------------------------------------------------------------------- */
const APERCUS = {
  accueil: {
    titre: "Accueil — vue d'ensemble",
    texte:
      "L'écran d'accueil regroupera les raccourcis vers les dépôts, les retraits et les "
      + 'transactions récentes, ainsi que l’état de vos numéros enregistrés.',
  },
  depot: {
    titre: 'Dépôt — créditer un compte bookmaker',
    texte:
      'Le parcours de dépôt se déroulera ici : choix de l’opérateur mobile money, choix du '
      + 'bookmaker, montant, puis instruction de paiement et justificatif.',
  },
  retrait: {
    titre: 'Retrait — récupérer ses gains',
    texte:
      'Le parcours de retrait se déroulera ici : numéro bénéficiaire, montant, confirmation, '
      + 'puis suivi du traitement par un agent.',
  },
  transactions: {
    titre: 'Transactions — suivre les demandes',
    texte:
      'La liste complète des demandes s’affichera ici, avec leur statut réel, leur historique '
      + 'et, en cas de refus, le motif communiqué.',
  },
  compte: {
    titre: 'Mon compte — profil et sécurité',
    texte:
      'Le profil, les numéros enregistrés et les réglages de sécurité seront accessibles ici.',
  },
};

export default function StadiumExperience() {
  const navigate = useNavigate();

  // Destination affichée dans le panneau de démonstration.
  const [destinationCourante, setDestinationCourante] = useState('accueil');
  const [panneauOuvert, setPanneauOuvert] = useState(false);

  // Verrou : vrai pendant l'ouverture du contenu. Empêche deux ouvertures
  // concurrentes si l'utilisateur clique plusieurs fois très vite.
  const [enMouvement, setEnMouvement] = useState(false);

  // Préférences : mouvement réduit (système ou choix explicite) et mode
  // simplifié pour les appareils peu puissants.
  const [reduireMouvement, setReduireMouvement] = useState(false);
  const [simplifie, setSimplifie] = useState(false);

  const portrait = usePortrait();
  // IMPORTANT : « simplifié » et « mouvement réduit » ne veulent pas dire la
  // même chose.
  //   - mouvement réduit (préférence système ou case cochée) : l'utilisateur
  //     demande explicitement MOINS DE MOUVEMENT, la navigation reste
  //     instantanée ;
  //   - simplifié (appareil peu puissant) : on retire les EFFETS COÛTEUX
  //     (fond flou, parallaxe du décor) mais on GARDE le déplacement du
  //     ballon, qui est le cœur de l'expérience et reste peu coûteux.
  // Les confondre supprimait purement et simplement l'animation sur tout
  // appareil à deux cœurs.
  const animationReduite = reduireMouvement;
  const calibrage = typeof window !== 'undefined'
    && new URLSearchParams(window.location.search).has('calibrage');
  const { etat, allerVers } = useStadiumCamera({
    reduireMouvement: animationReduite,
    portrait,
  });
  const ouvertureRef = useRef(null);

  // Géométrie réellement affichée : la MÊME que celle utilisée par le ballon.
  const destinations = useMemo(() => destinationsAffichees(DESTINATIONS, portrait), [portrait]);

  // Préférence système : on l'écoute sans jamais la forcer.
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduireMouvement(mq.matches);
    const surChangement = (e) => setReduireMouvement(e.matches);
    mq.addEventListener('change', surChangement);
    return () => mq.removeEventListener('change', surChangement);
  }, []);

  /**
   * Mode simplifié automatique : on regarde le nombre de cœurs et la mémoire
   * déclarée. Ces informations ne sont pas disponibles partout ; en leur
   * absence on ne simplifie RIEN (choix conservateur : mieux vaut une scène
   * complète qu'un mode dégradé imposé à tort).
   */
  useEffect(() => {
    if (typeof navigator === 'undefined') return;
    // Seul le nombre de cœurs est utilisé : `deviceMemory` est souvent absent
    // et arrondi, ce qui déclenchait le mode simplifié sur des machines
    // parfaitement capables. Seuil volontairement très bas (2 cœurs).
    const coeurs = navigator.hardwareConcurrency;
    if (typeof coeurs === 'number' && coeurs <= 2) setSimplifie(true);
  }, []);

  // Nettoyage du minuteur d'ouverture au démontage.
  useEffect(() => () => {
    if (ouvertureRef.current) clearTimeout(ouvertureRef.current);
  }, []);

  const destinationActive = etat.destinationId;

  /**
   * Choix d'une destination.
   *
   * - Si la destination est déjà la destination courante ET que le panneau
   *   est ouvert, on ne relance rien : cela évite un aller-retour inutile.
   * - Sinon on lance le trajet. Le contenu s'ouvre APRÈS l'arrivée
   *   (`TIMING.open`), pas au clic : c'est ce qui rend la navigation lisible.
   */
  const choisir = useCallback(
    (id) => {
      const destination = trouverDestination(id);
      if (!destination) return;

      if (enMouvement) return;      // une ouverture est déjà en cours

      setPanneauOuvert(false);
      setEnMouvement(true);

      const lance = allerVers(id, () => {
        setDestinationCourante(id);
        setPanneauOuvert(true);
        setEnMouvement(false);
      });

      if (!lance) {
        setEnMouvement(false);
        return;
      }

      // Filet de sécurité : si l'animation est interrompue par le navigateur
      // (onglet en arrière-plan, par exemple), le verrou ne doit pas rester
      // bloqué et empêcher toute navigation.
      if (ouvertureRef.current) clearTimeout(ouvertureRef.current);
      ouvertureRef.current = setTimeout(() => setEnMouvement(false), TIMING.open + 900);
    },
    [allerVers, enMouvement]
  );

  const retourAccueil = useCallback(() => choisir('accueil'), [choisir]);

  /** Passage à la vraie route : la navigation réelle est déjà préparée. */
  const allerVersLaRoute = useCallback(() => {
    const destination = trouverDestination(destinationCourante);
    if (destination) navigate(destination.route);
  }, [destinationCourante, navigate]);

  const apercu = APERCUS[destinationCourante] || APERCUS.accueil;
  const destinationCouranteObj = useMemo(
    () => trouverDestination(destinationCourante),
    [destinationCourante]
  );

  return (
    <div
      className="sd-racine"
      // `?calibrage=1` affiche les repères de mesure (outil de réglage, sans
      // effet sur l'usage normal).
      data-calibrage={calibrage || undefined}
      data-mouvement-reduit={reduireMouvement || undefined}
      data-simplifie={simplifie || undefined}
    >
      <StadiumScene camera={etat.camera} simplifie={simplifie}>
        {/* Le décor affiche déjà « Bienvenue sur JASpay » (titre de la
            direction artistique validée). Un texte dans une image n'étant pas
            lisible par un lecteur d'écran, un vrai <h1> porte le titre pour
            l'accessibilité : il est visuellement masqué, jamais supprimé.
            Le texte visible ici est l'accroche, qui n'existe pas dans l'image. */}
        <h1 className="sd-titre-lecteur">Bienvenue sur JASpay — Stadium Experience</h1>

        <div className="sd-demo">
          <span className="sd-badge">Prototype — données fictives</span>
          <label className="sd-option">
            <input
              type="checkbox"
              checked={reduireMouvement}
              onChange={(e) => setReduireMouvement(e.target.checked)}
            />
            Réduire les animations
          </label>
          <label className="sd-option">
            <input
              type="checkbox"
              checked={simplifie}
              onChange={(e) => setSimplifie(e.target.checked)}
            />
            Mode simplifié
          </label>
        </div>

        <StadiumTransition
          destinations={destinations}
          positionBallon={etat.ballon}
          progression={etat.progression}
          destinationActive={destinationActive}
          destinationChoisie={destinationCourante}
          desactive={enMouvement}
          reduireMouvement={animationReduite}
          onChoisir={choisir}
        />

        <div className="sd-etat" role="status" aria-live="polite">
          <span className="sd-etat-point" aria-hidden="true" />
          {enMouvement
            ? `Déplacement vers ${trouverDestination(destinationActive)?.label || '…'}`
            : `Destination : ${destinationCouranteObj?.label || 'Accueil'}`}
        </div>
      </StadiumScene>

      <StadiumNavigation
        destinationCourante={destinationCourante}
        onChoisir={choisir}
        visible={animationReduite}
      />

      {panneauOuvert && (
        <div className="sd-panneau" role="region" aria-label="Aperçu de la destination">
          <h2>{apercu.titre}</h2>
          <p>{apercu.texte}</p>
          <p className="sd-panneau-note">
            Vue de démonstration. Aucun solde, aucun montant et aucune transaction réelle ne sont
            affichés : ce prototype sert uniquement à valider l’expérience de navigation.
          </p>
          <div className="sd-panneau-actions">
            <button type="button" className="sd-bouton" onClick={allerVersLaRoute}>
              Ouvrir l’écran réel
            </button>
            <button
              type="button"
              className="sd-bouton sd-bouton--discret"
              onClick={() => setPanneauOuvert(false)}
            >
              Fermer l’aperçu
            </button>
            <button type="button" className="sd-bouton sd-bouton--discret" onClick={retourAccueil}>
              Retour à l’accueil
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
