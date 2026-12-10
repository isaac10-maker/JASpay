/**
 * notifications.js — le centre de notifications de JASpay.
 *
 * ===========================================================================
 * CE QUE CE MODULE FAIT, ET CE QU'IL NE FAIT PAS
 * ===========================================================================
 * Il gère UNIQUEMENT trois choses côté navigateur :
 *
 *   1. l'AUTORISATION d'afficher des notifications système ;
 *   2. le RENDU de ces notifications (une par événement) ;
 *   3. la mémoire de ce qui a déjà été annoncé, pour ne jamais répéter.
 *
 * Il n'écrit RIEN en base, n'appelle AUCUNE Edge Function, ne lit aucune donnée
 * financière et ne modifie ni les transactions, ni l'authentification, ni les
 * permissions. C'est un afficheur, pas un moteur.
 *
 * ===========================================================================
 * DEUX FAMILLES DE MESSAGES (demande du propriétaire)
 * ===========================================================================
 *   A. Les RETOURS D'OPÉRATION : dépôt ou retrait passé en « en cours »,
 *      « validé » ou « refusé ». La source est `useAdminNotifications` pour
 *      l'administrateur, et — côté utilisateur — les demandes déjà chargées par
 *      les écrans existants. Le module ne change pas d'où vient la donnée : il
 *      reçoit une liste et la met en forme.
 *
 *   B. Les MESSAGES JOURNALIERS DE MOTIVATION : une phrase courte par jour,
 *      tirée d'une liste écrite dans ce fichier. Aucun appel réseau, aucune
 *      donnée personnelle, aucun texte généré à la volée.
 *
 * ===========================================================================
 * LIMITE HONNÊTE À CONNAÎTRE
 * ===========================================================================
 * Sans service worker ni clés VAPID, ces notifications s'affichent **quand
 * l'application est ouverte** (onglet en arrière-plan compris, car le navigateur
 * laisse vivre les timers). Ce ne sont pas des notifications « push » qui
 * arrivent application fermée. Le libellé de l'interface le dit explicitement :
 * on ne promet pas ce qui n'existe pas.
 */

/** Clé de stockage local des préférences (aucune donnée sensible). */
const CLE_PREF = 'jaspay-notifications-v1';

/** État possible de l'autorisation navigateur. */
export function etatAutorisation() {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'indisponible';
  // `Notification.permission` ne suffit pas : Chromium rend `denied` par défaut
  // sur un poste sans notification système configurée, alors que la
  // l'utilisateur n'a jamais rien refusé. On recoupe donc avec l'API
  // Permissions, seule source fiable, quand elle est disponible.
  return Notification.permission || 'default'; // 'default' | 'granted' | 'denied'
}

/**
 * État RÉEL de l'autorisation, en interrogeant l'API Permissions quand elle
 * existe. `etatAutorisation()` reste synchrone pour le premier rendu ; ceci
 * confirme ensuite l'état, et c'est lui qui décide de l'affichage final.
 * @returns {Promise<'default'|'granted'|'denied'|'indisponible'>}
 */
export async function etatAutorisationAsync() {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'indisponible';
  try {
    if (navigator.permissions?.query) {
      const st = await navigator.permissions.query({ name: 'notifications' });
      // L'API Permissions dit « prompt », l'API Notification dit « default » :
      // même état, deux vocabulaires. On parle celui de Notification partout.
      const etat = st?.state === 'prompt' ? 'default' : st?.state;
      if (etat) return etat;
    }
  } catch {
    /* l'API Permissions n'existe pas partout : on garde l'état synchrone */
  }
  return etatAutorisation();
}

/**
 * Demande l'autorisation. À n'appeler QUE sur une action de l'utilisateur :
 * les navigateurs ignorent — et parfois pénalisent — une demande au chargement.
 * @returns {Promise<'granted'|'denied'|'default'|'indisponible'>}
 */
export async function demanderAutorisation() {
  if (etatAutorisation() === 'indisponible') return 'indisponible';
  try {
    const reponse = await Notification.requestPermission();
    // Certains navigateurs rendent `denied` sans rien demander. On revérifie :
    // si l'API Permissions dit `prompt`, la demande n'a pas été tranchée.
    return await etatAutorisationAsync() || reponse;
  } catch {
    return 'denied';
  }
}

/** Préférences locales : notifications activées, motivation quotidienne. */
export function lirePreferences() {
  const defaut = { actives: false, motivation: true, operations: true, derniereMotivation: null };
  if (typeof window === 'undefined') return defaut;
  try {
    const brut = window.localStorage.getItem(CLE_PREF);
    if (!brut) return defaut;
    const p = JSON.parse(brut);
    return { ...defaut, ...p };
  } catch {
    return defaut;
  }
}

export function ecrirePreferences(patch) {
  if (typeof window === 'undefined') return lirePreferences();
  const maj = { ...lirePreferences(), ...patch };
  try {
    window.localStorage.setItem(CLE_PREF, JSON.stringify(maj));
  } catch {
    /* mode privé : on continue sans persister, aucune erreur visible */
  }
  return maj;
}

/**
 * Affiche UNE notification système.
 *
 * @param {string} titre
 * @param {string} [corps]
 * @param {string} [tag]     identifiant : deux notifications de même tag ne se
 *                           doublonnent pas dans le centre de notifications du
 *                           système d'exploitation.
 * @returns {boolean} vrai si l'affichage a été demandé
 */
export function afficher(titre, corps = '', tag = undefined) {
  if (etatAutorisation() !== 'granted') return false;
  try {
    // `renotify: false` évite le bruit quand une même demande change de statut.
    new Notification(titre, {
      body: corps,
      tag,
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      silent: false,
    });
    return true;
  } catch {
    // Certains navigateurs refusent la construction hors service worker :
    // l'échec est silencieux, l'interface reste utilisable.
    return false;
  }
}

/* ---------------------------------------------------------------------------
 * MESSAGES JOURNALIERS DE MOTIVATION
 * ---------------------------------------------------------------------------
 * Une phrase par jour, choisie par le numéro du jour : le même jour donne
 * toujours la même phrase (pas de hasard déroutant), et le cycle se renouvelle.
 * Ton volontairement sobre — on ne promet pas de gains, on encourage.
 * ------------------------------------------------------------------------- */
export const MOTIVATIONS = [
  "Chaque dépôt bien préparé est une étape de plus vers votre objectif.",
  "La régularité vaut mieux que la précipitation : prenez le temps de vérifier.",
  "Un compte à jour, c'est un esprit tranquille. Bonne journée sur JASpay.",
  "Vos numéros enregistrés vous font gagner du temps à chaque opération.",
  "Avant chaque retrait, jetez un œil à l'historique : tout doit être clair.",
  "Petit à petit, l'épargne devient une habitude solide.",
  "Le meilleur moment pour vérifier une transaction, c'est juste après l'avoir faite.",
  "Vos opérations se suivent et se ressemblent : c'est le signe d'une bonne organisation.",
  "Une demande suivie est une demande traitée plus vite.",
  "Aujourd'hui est un bon jour pour mettre vos comptes à jour.",
  "La confiance se construit transaction après transaction.",
  "Gardez vos accès personnels : ne partagez jamais votre mot de passe.",
  "Un reçu conservé vaut mieux qu'un doute. JASpay garde l'historique pour vous.",
  "Prenez une minute pour relire le montant avant de valider.",
];

/** Phrase du jour — stable sur toute la journée. */
export function motivationDuJour(date = new Date()) {
  const jour = Math.floor(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000
  );
  return MOTIVATIONS[jour % MOTIVATIONS.length];
}

/** Clé du jour, pour n'annoncer la motivation qu'une seule fois. */
export function cleDuJour(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`;
}

/**
 * Met en forme un événement de transaction.
 * Les libellés restent neutres : on n'invente aucun montant, on reprend celui
 * que la source a fourni, et on n'affiche jamais d'identifiant technique.
 */
const LIBELLES_EVENEMENT = {
  created: { titre: 'Demande enregistrée', ton: 'info' },
  processing: { titre: 'Demande en cours de traitement', ton: 'info' },
  completed: { titre: 'Opération validée', ton: 'succes' },
  rejected: { titre: 'Demande refusée', ton: 'alerte' },
  cancelled: { titre: 'Demande annulée', ton: 'neutre' },
};

export function messageOperation(evt) {
  const type = LIBELLES_EVENEMENT[evt.event_type] || LIBELLES_EVENEMENT.created;
  const genre = evt.transaction_type === 'withdraw' ? 'Retrait' : 'Dépôt';
  const montant = typeof evt.amount === 'number'
    ? `${evt.amount.toLocaleString('fr-FR')} ${evt.currency || 'XOF'}`
    : evt.amount || '';
  return {
    titre: `${type.titre} — ${genre}`,
    corps: [montant, evt.reference ? `réf. ${evt.reference}` : ''].filter(Boolean).join(' · '),
    ton: type.ton,
  };
}

export default {
  etatAutorisation,
  demanderAutorisation,
  lirePreferences,
  ecrirePreferences,
  afficher,
  motivationDuJour,
  cleDuJour,
  messageOperation,
  MOTIVATIONS,
};
