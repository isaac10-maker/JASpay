/**
 * StadiumNotifications — le panneau qui se déplie sous la cloche du header.
 *
 * ===========================================================================
 * CE QUE FAIT LE BOUTON, TRÈS CONCRÈTEMENT
 * ===========================================================================
 * Le bouton de la cloche était décoratif : il n'avait aucun `onClick` et ne
 * pouvait donc rien activer. Il ouvre maintenant ce panneau, qui propose :
 *
 *   1. « Activer les notifications » → demande l'autorisation du navigateur
 *      (seulement au clic, jamais au chargement) ;
 *   2. deux interrupteurs :
 *        · retours d'opération (dépôt / retrait validé, refusé, en cours) ;
 *        · message quotidien de motivation (une phrase par jour, sans réseau) ;
 *   3. la liste des dernières notifications reçues, avec leur heure ;
 *   4. un état HONNÊTE quand l'autorisation est refusée : le texte explique
 *      qu'il faut passer par les réglages du site, au lieu d'échouer en
 *      silence.
 *
 * ===========================================================================
 * CE QU'IL NE FAIT PAS
 * ===========================================================================
 * Aucun appel Supabase, aucune écriture en base, aucune lecture de montant
 * depuis le panneau : il reçoit `operations` de l'appelant (qui, lui, sait d'où
 * vient la donnée) et les affiche. Les droits, les routes et l'authentification
 * ne sont pas touchés.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  afficher,
  cleDuJour,
  demanderAutorisation,
  ecrirePreferences,
  etatAutorisation,
  etatAutorisationAsync,
  lirePreferences,
  messageOperation,
  motivationDuJour,
} from './notifications';
import { Icone } from './stadiumIcons';

/**
 * Met en forme un retour d'opération, quelle que soit sa provenance :
 *   - un événement brut `{ event_type, transaction_type, amount }` (dépôt ou
 *     retrait tel que le décrivent les tables) ;
 *   - ou une entrée déjà rédigée `{ titre, texte }`, comme celles que produit
 *     `useTransactionNotifications` en temps réel.
 * Le panneau ne décide donc pas d'où vient la donnée : il l'affiche.
 */
function normaliser(o) {
  if (o.event_type || o.transaction_type) return { ...messageOperation(o), id: o.id, quand: o.created_at };
  return {
    id: o.id,
    titre: o.titre || 'Opération',
    corps: o.corps || o.texte || '',
    ton: o.ton === 'erreur' ? 'alerte' : o.ton || 'info',
    quand: o.created_at || (o.creeA ? new Date(o.creeA).toISOString() : new Date().toISOString()),
  };
}

/** Formate une heure courte, sans dépendance. */
function heure(iso) {
  try {
    return new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export default function StadiumNotifications({ operations = [] }) {
  const [ouvert, setOuvert] = useState(false);
  const [permission, setPermission] = useState(etatAutorisation);
  const [prefs, setPrefs] = useState(lirePreferences);
  const [journal, setJournal] = useState([]);
  const [busy, setBusy] = useState(false);
  const ref = useRef(null);
  // On ne rejoue QUE ce qui arrive après l'ouverture de la page : un retour
  // d'opération ancien n'a pas à réapparaître ni à sonner à chaque visite.
  const dejaAnnonce = useRef(new Set(operations.map((o) => o && o.id).filter(Boolean)));
  const motivationFaite = useRef(new Set());

  // L'état lu au premier rendu est confirmé par l'API Permissions : c'est elle
  // qui distingue « jamais demandé » de « refusé » selon les navigateurs.
  useEffect(() => {
    let vivant = true;
    etatAutorisationAsync().then((e) => {
      if (vivant) setPermission(e);
    });
    return () => {
      vivant = false;
    };
  }, []);

  // Fermeture au clic extérieur ou à Échap : un panneau ouvert doit se fermer.
  useEffect(() => {
    if (!ouvert) return undefined;
    const surClic = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOuvert(false);
    };
    const surTouche = (e) => {
      if (e.key === 'Escape') setOuvert(false);
    };
    document.addEventListener('mousedown', surClic);
    document.addEventListener('keydown', surTouche);
    return () => {
      document.removeEventListener('mousedown', surClic);
      document.removeEventListener('keydown', surTouche);
    };
  }, [ouvert]);

  /**
   * Nouveaux retours d'opération : on les ajoute au journal, et on les annonce
   * au système SI l'utilisateur a activé les deux (autorisation + préférence).
   */
  useEffect(() => {
    if (!prefs.operations || operations.length === 0) return;
    const nouveaux = operations
      .filter((o) => o && o.id && !dejaAnnonce.current.has(o.id))
      .slice(0, 5);
    if (nouveaux.length === 0) return;
    nouveaux.forEach((o) => dejaAnnonce.current.add(o.id));
    const messages = nouveaux.map(normaliser);
    setJournal((j) => {
      const connus = new Set(j.map((x) => x.id));
      return [...messages.filter((m) => !connus.has(m.id)), ...j].slice(0, 20);
    });
    if (prefs.actives && permission === 'granted') {
      messages.forEach((m) => afficher(m.titre, m.corps, `tx-${m.id}`));
    }
  }, [operations, prefs.operations, prefs.actives, permission]);

  /**
   * Message quotidien de motivation : un seul par jour, à la première visite
   * de la journée. Aucune requête réseau.
   */
  useEffect(() => {
    if (!prefs.motivation) return;
    const jour = cleDuJour();
    // Le message du jour ne doit apparaître QU'UNE fois : la date mémorisée
    // suffit en temps normal, ce verrou couvre le double montage des effets
    // (mode strict de React en développement).
    if (prefs.derniereMotivation === jour || motivationFaite.current.has(jour)) return;
    motivationFaite.current.add(jour);
    const texte = motivationDuJour();
    setJournal((j) => {
      const id = `motiv-${jour}`;
      if (j.some((x) => x.id === id)) return j;
      return [
        { id, titre: 'Votre message du jour', corps: texte, ton: 'motivation', quand: new Date().toISOString() },
        ...j,
      ].slice(0, 20);
    });
    if (prefs.actives && permission === 'granted') {
      afficher('Votre message du jour', texte, `motiv-${jour}`);
    }
    const maj = ecrirePreferences({ derniereMotivation: jour });
    setPrefs(maj);
  }, [prefs.motivation, prefs.actives, prefs.derniereMotivation, permission]);

  /**
   * Activation : l'utilisateur clique, on demande l'autorisation (si elle
   * n'est pas déjà donnée), puis on enregistre le choix. Rien de tout cela ne
   * se produit au chargement de la page.
   */
  const activer = useCallback(async () => {
    setBusy(true);
    const reponse = permission === 'granted' ? 'granted' : await demanderAutorisation();
    setPermission(reponse);
    if (reponse === 'granted') {
      setPrefs(ecrirePreferences({ actives: true }));
      // Confirmation immédiate : l'utilisateur voit que ça marche.
      afficher(
        'Notifications activées',
        'Vous recevrez vos retours de dépôt et de retrait.',
        'activation'
      );
    } else {
      setPrefs(ecrirePreferences({ actives: false }));
    }
    setBusy(false);
  }, [permission]);

  const basculer = useCallback((cle) => {
    setPrefs((p) => ecrirePreferences({ [cle]: !p[cle] }));
  }, []);

  // La pastille compte ce qui n'a PAS encore été lu : à l'ouverture du
  // panneau, tout ce qui est affiché est considéré comme vu.
  const [lus, setLus] = useState(0);
  const compte = Math.max(0, journal.length - lus);
  const accorde = permission === 'granted' && prefs.actives;

  return (
    <div className="sd-notif" ref={ref}>
      <button
        type="button"
        className={`sd-nav-cloche${accorde ? ' sd-nav-cloche--on' : ''}`}
        onClick={() => setOuvert((v) => {
          // À l'ouverture, le compteur retombe : c'est le sens d'une cloche.
          if (!v) setLus(journal.length);
          return !v;
        })}
        aria-expanded={ouvert}
        aria-haspopup="dialog"
        aria-label={
          compte > 0
            ? `Notifications, ${compte} message${compte > 1 ? 's' : ''}`
            : 'Notifications'
        }
      >
        <Icone nom="bell" className="sd-nav-cloche-icone" />
        {compte > 0 && <span className="sd-nav-pastille" aria-hidden="true">{compte > 9 ? '9+' : compte}</span>}
      </button>

      {ouvert && (
        <div className="sd-notif-panneau" role="dialog" aria-label="Centre de notifications">
          <div className="sd-notif-tete">
            <p className="sd-notif-titre">Notifications</p>
            <button type="button" className="sd-notif-fermer" onClick={() => setOuvert(false)} aria-label="Fermer">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
              </svg>
            </button>
          </div>

          {/* --- État de l'autorisation, sans détour ------------------------ */}
          <div className="sd-notif-etat">
            {permission === 'indisponible' && (
              <p className="sd-notif-note">Ce navigateur ne gère pas les notifications système.</p>
            )}
            {permission === 'denied' && (
              <p className="sd-notif-note sd-notif-note--alerte">
                Notifications bloquées pour ce site. Autorisez-les dans les réglages du navigateur,
                puis revenez ici.
              </p>
            )}
            {permission === 'default' && (
              <button type="button" className="sd-notif-bouton" onClick={activer} disabled={busy}>
                {busy ? 'Autorisation…' : 'Activer les notifications'}
              </button>
            )}
            {permission === 'granted' && prefs.actives && (
              <p className="sd-notif-note sd-notif-note--ok">
                Notifications activées sur cet appareil.
              </p>
            )}
            {/* Autorisation déjà donnée mais alertes coupées : le bouton reste,
                il ne redemande simplement rien au navigateur. */}
            {permission === 'granted' && !prefs.actives && (
              <button type="button" className="sd-notif-bouton" onClick={activer} disabled={busy}>
                {busy ? 'Activation…' : 'Activer les notifications'}
              </button>
            )}
          </div>

          {/* --- Les deux familles de messages ------------------------------ */}
          <ul className="sd-notif-choix">
            <li>
              <label className="sd-notif-switch">
                <input
                  type="checkbox"
                  checked={prefs.operations}
                  onChange={() => basculer('operations')}
                />
                <span>
                  <strong>Retours de dépôt et de retrait</strong>
                  <em>Demande enregistrée, en cours, validée ou refusée.</em>
                </span>
              </label>
            </li>
            <li>
              <label className="sd-notif-switch">
                <input
                  type="checkbox"
                  checked={prefs.motivation}
                  onChange={() => basculer('motivation')}
                />
                <span>
                  <strong>Message du jour</strong>
                  <em>Une phrase de motivation chaque matin, sans réseau.</em>
                </span>
              </label>
            </li>
          </ul>

          {/* --- Journal --------------------------------------------------- */}
          <ul className="sd-notif-journal">
            {journal.length === 0 && (
              <li className="sd-notif-vide">Aucun message pour l’instant.</li>
            )}
            {journal.map((n) => (
              <li key={n.id} className={`sd-notif-item sd-notif-item--${n.ton || 'info'}`}>
                <p className="sd-notif-item-titre">{n.titre}</p>
                {n.corps && <p className="sd-notif-item-corps">{n.corps}</p>}
                <p className="sd-notif-item-heure">{heure(n.quand)}</p>
              </li>
            ))}
          </ul>

          <p className="sd-notif-pied">
            Les alertes s’affichent tant que l’application est ouverte dans votre navigateur.
          </p>
        </div>
      )}
    </div>
  );
}
