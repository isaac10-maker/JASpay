import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

/**
 * NotificationBell — cloche de notification avec compteur et liste courte.
 *
 * S'y ajoutent les notifications NATIVES du navigateur, mais uniquement si
 * l'administrateur les active explicitement. La permission n'est JAMAIS
 * demandee au chargement : les navigateurs sanctionnent cette pratique, et
 * c'est desagreable pour l'utilisateur.
 *
 * Il ne s'agit PAS de notifications Push hors ligne : celles-ci exigeraient un
 * service worker, un abonnement Push et des cles VAPID. Ce chantier n'est pas
 * fait ici, et l'interface ne le promet pas.
 */
export default function NotificationBell({
  notifications = [],
  compteur = 0,
  onOuvrir,
  onLire,
  onToutLire,
}) {
  const [ouvert, setOuvert] = useState(false);
  const [permission, setPermission] = useState(
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'indisponible'
  );
  const ref = useRef(null);

  // Fermer au clic exterieur : un panneau ouvert doit pouvoir se refermer.
  useEffect(() => {
    if (!ouvert) return undefined;
    const surClic = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOuvert(false);
    };
    document.addEventListener('mousedown', surClic);
    return () => document.removeEventListener('mousedown', surClic);
  }, [ouvert]);

  // Notification native pour la plus recente, si autorisee.
  const derniereNotifiee = useRef(null);
  useEffect(() => {
    if (permission !== 'granted') return;
    const derniere = notifications[notifications.length - 1];
    if (!derniere || derniereNotifiee.current === derniere.id) return;
    derniereNotifiee.current = derniere.id;
    try {
      // `tag` evite les doublons d'un meme evenement.
      new Notification(derniere.titre, { body: derniere.texte, tag: derniere.id });
    } catch {
      // Certains navigateurs refusent la construction hors service worker :
      // l'echec est silencieux, la notification interne reste visible.
    }
  }, [notifications, permission]);

  const demanderPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const reponse = await Notification.requestPermission();
      setPermission(reponse);
    } catch {
      setPermission('refusee');
    }
  };

  const ouvrirPanneau = () => {
    setOuvert((v) => !v);
    if (!ouvert && onOuvrir) onOuvrir();
  };

  // La cloche reste toujours visible : une notification non lue doit pouvoir
  // etre consultee meme si la liste est vide a l'instant present.


  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={ouvrirPanneau}
        aria-expanded={ouvert}
        aria-label={
          compteur > 0
            ? `Notifications, ${compteur} nouvelle${compteur > 1 ? 's' : ''}`
            : 'Notifications'
        }
        className="relative inline-flex items-center justify-center w-10 h-10 rounded-lg text-white/70 hover:text-electric-400 hover:bg-white/10 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-electric-400"
      >
        <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.4-1.4A2 2 0 0 1 18 14.2V11a6 6 0 1 0-12 0v3.2a2 2 0 0 1-.6 1.4L4 17h5m6 0a3 3 0 1 1-6 0" />
        </svg>
        {compteur > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[1.15rem] h-[1.15rem] px-1 rounded-full bg-danger text-white text-[10px] font-bold flex items-center justify-center">
            {compteur > 99 ? '99+' : compteur}
          </span>
        )}
      </button>

      {ouvert && (
        <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-white/15 bg-space-900 shadow-xl z-50 overflow-hidden">
          <div className="flex items-center justify-between px-3 py-2 border-b border-white/10">
            <p className="text-xs font-semibold text-white">Demandes récentes</p>
            <button
              type="button"
              onClick={() => { if (onToutLire) onToutLire(); }}
              className="text-[11px] text-white/50 hover:text-white/80"
            >
              Tout marquer comme lu
            </button>
          </div>

          <ul className="max-h-72 overflow-y-auto">
            {notifications.length === 0 && (
              <li className="px-3 py-4 text-xs text-white/50">Aucune notification.</li>
            )}
            {notifications.slice(0, 8).map((n) => (
              <li key={n.id} className={`border-b border-white/5 last:border-0 ${n.read_at ? 'opacity-60' : ''}`}>
                <Link
                  to="/admin/transactions"
                  onClick={() => {
                    setOuvert(false);
                    // Marquage comme lu : sa propre ligne uniquement.
                    if (!n.read_at && onLire) onLire(n.id);
                  }}
                  className="block px-3 py-2.5 hover:bg-white/5 transition-colors"
                >
                  <p className={`text-xs font-semibold ${
                    n.event_type === 'rejected'
                      ? 'text-danger'
                      : n.event_type === 'completed'
                        ? 'text-success-500'
                        : 'text-electric-300'
                  }`}>
                    {n.title}
                  </p>
                  <p className="text-[11px] text-white/60 mt-0.5">{n.body}</p>
                  <p className="text-[10px] text-electric-400 mt-1">Voir la demande →</p>
                </Link>
              </li>
            ))}
          </ul>

          <div className="px-3 py-2 border-t border-white/10">
            {permission === 'granted' ? (
              <p className="text-[10px] text-success-500">Notifications du navigateur activées.</p>
            ) : permission === 'denied' ? (
              <p className="text-[10px] text-white/40">
                Notifications du navigateur bloquées. Autorisez-les dans les réglages du site.
              </p>
            ) : permission === 'indisponible' ? (
              <p className="text-[10px] text-white/40">Notifications du navigateur non disponibles ici.</p>
            ) : (
              <button
                type="button"
                onClick={demanderPermission}
                className="text-[11px] text-electric-400 hover:text-electric-300"
              >
                Activer les notifications du navigateur
              </button>
            )}
            <p className="text-[10px] text-white/30 mt-1">
              Uniquement lorsque l’application est ouverte.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
