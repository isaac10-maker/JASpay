import { Link } from 'react-router-dom';
import {
  getStatusLabel,
  getStatusColor,
  getStatusBorder,
  getTypeLabel,
} from '../utils/transactionStatus';
import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import BackButton from '../components/BackButton';
import PageShell from '../components/PageShell';
import { useTransactionNotifications } from '../hooks/useTransactionNotifications';

// Classe de bordure du badge de statut.
//
// AVANT : `border-${getStatusColor(...) === 'text-success-500' ? 'success-100' : ...}`
// construisait le nom de classe a l'execution. Tailwind lit le source pour
// decider quelles classes generer : une classe assemblee par concatenation
// n'existe dans aucun fichier, donc `border-success-100` n'etait JAMAIS
// produite, et le badge s'affichait sans bordure. La table ci-dessous ecrit
// chaque classe en toutes lettres.

/**
 * Motif du dernier rejet, s'il existe.
 *
 * `events` est la liste des transitions de CETTE transaction. On ne retient
 * que celle qui a mene a `rejected`, et on n'affiche rien si la note est vide :
 * mieux vaut pas de motif qu'un motif invente.
 */
function motifDeRejet(tx) {
  const evenements = Array.isArray(tx.events) ? tx.events : [];
  const rejet = evenements
    .filter((e) => e.new_status === 'rejected' && e.notes)
    .sort((a, b) => new Date(b.changed_at || 0) - new Date(a.changed_at || 0))[0];
  return rejet ? rejet.notes : null;
}

export default function Transactions() {
  const { user } = useAuth();
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  // Message discret affiche quand un statut change en direct.
  const [annonce, setAnnonce] = useState(null);

  useEffect(() => {
    loadTransactions();
  }, [filterStatus]);

  // Abonnement Realtime limite aux transactions DE L'UTILISATEUR CONNECTE.
  // RLS applique deja ce cloisonnement cote Supabase ; le hook verifie en plus
  // `user_id` avant d'afficher quoi que ce soit. Aucun evenement d'un autre
  // utilisateur ne peut donc atteindre cet ecran.
  const { notifications } = useTransactionNotifications({
    portee: 'utilisateur',
    userId: user?.id || null,
  });

  // Une notification = un changement de statut reel. On recharge la liste
  // depuis la base : le statut affiche vient TOUJOURS de PostgreSQL, jamais
  // d'un etat local qui pourrait diverger si le rechargement echoue.
  useEffect(() => {
    if (!notifications.length) return;
    const derniere = notifications[notifications.length - 1];
    setAnnonce(derniere);
    loadTransactions();
    const t = setTimeout(() => setAnnonce(null), 8000);
    return () => clearTimeout(t);
  }, [notifications]);

  const loadTransactions = async () => {
    setLoading(true);
    setError('');

    try {
      let query = supabase
        .from('transactions')
        .select(`
          *,
          bookmaker:bookmakers (name, technical_id),
          provider:payment_providers (name, technical_id),
          events:transaction_events (old_status, new_status, changed_by, changed_at, notes)
        `)
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      if (filterStatus !== 'all') {
        query = query.eq('status', filterStatus);
      }

      const { data, error: err } = await query;

      if (err) throw err;
      setTransactions(data || []);
    } catch (err) {
      setError(err.message || 'Erreur lors du chargement des transactions.');
    } finally {
      setLoading(false);
    }
  };

      
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex items-center gap-3">
          <div className="w-6 h-6 border-2 border-electric-500 border-t-transparent rounded-full animate-spin"></div>
          <span className="text-white font-medium">Chargement…</span>
        </div>
      </div>
    );
  }

  return (
    <PageShell>
      <div className="responsive-container py-6">
        <BackButton fallback="/" label="Retour" className="mb-4" />
        {/* Annonce discrete d'un changement de statut recu en direct.
            `aria-live="polite"` : les lecteurs d'ecran l'annoncent sans
            interrompre la lecture en cours. */}
        {annonce && (
          <div
            role="status"
            aria-live="polite"
            className={`mb-4 p-3 rounded-lg border text-sm flex items-start justify-between gap-3 ${
              annonce.ton === 'erreur'
                ? 'bg-danger/15 border-danger/40 text-danger'
                : annonce.ton === 'succes'
                  ? 'bg-success-600/15 border-success-600/40 text-success-500'
                  : 'bg-electric-500/10 border-electric-500/30 text-electric-300'
            }`}
          >
            <span>
              <strong className="font-semibold">{annonce.titre}</strong>
              <span className="block text-xs opacity-80 mt-0.5">{annonce.texte}</span>
            </span>
            <button
              type="button"
              onClick={() => setAnnonce(null)}
              className="shrink-0 opacity-60 hover:opacity-100"
              aria-label="Fermer l’annonce"
            >
              ×
            </button>
          </div>
        )}

        <div className="flex flex-col md:flex-row md:items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-white">Mes transactions</h1>
            <p className="text-gray-300">
              Historique de vos dépôts et retraits.
            </p>
          </div>
          <div className="mt-4 md:mt-0">
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="input-field w-auto md:w-48"
            >
              <option value="all">Tous les statuts</option>
              <option value="pending">En attente</option>
              <option value="processing">En cours</option>
              <option value="awaiting_user_action">Action requise</option>
              <option value="completed">Validées</option>
              <option value="rejected">Rejetées</option>
              <option value="cancelled">Annulées</option>
            </select>
          </div>
        </div>

        {error && (
          <div className="mb-6 p-3 bg-danger/20 border border-danger/40 text-danger text-sm rounded-lg">
            {error}
          </div>
        )}

        {transactions.length === 0 ? (
          <div className="card text-center py-12">
            <div className="w-12 h-12 bg-white/10 rounded-full flex items-center justify-center mx-auto mb-4">
              <span className="text-gray-400">📋</span>
            </div>
            <h3 className="text-lg font-bold text-white mb-2">Aucune transaction</h3>
            <p className="text-gray-300 mb-6">
              Vous n'avez pas encore effectué de dépôt ou de retrait.
            </p>
            <div className="flex justify-center gap-3">
              <Link to="/depot" className="btn-primary">Effectuer un dépôt</Link>
              <Link to="/retrait" className="btn-secondary">Effectuer un retrait</Link>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-white/5">
                  <th className="px-4 py-3 text-sm font-medium text-gray-300 border-b border-white/20">Référence</th>
                  <th className="px-4 py-3 text-sm font-medium text-gray-300 border-b border-white/20">Type</th>
                  <th className="px-4 py-3 text-sm font-medium text-gray-300 border-b border-white/20">Bookmaker</th>
                  <th className="px-4 py-3 text-sm font-medium text-gray-300 border-b border-white/20">Montant</th>
                  <th className="px-4 py-3 text-sm font-medium text-gray-300 border-b border-white/20">Statut</th>
                  <th className="px-4 py-3 text-sm font-medium text-gray-300 border-b border-white/20">Date</th>
                  <th className="px-4 py-3 text-sm font-medium text-gray-300 border-b border-white/20">Action</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((tx) => (
                  <tr key={tx.id} className="border-b border-white/10 hover:bg-white/5 transition-colors">
                    <td className="px-4 py-3 text-sm font-mono text-white">
                      {tx.transaction_reference}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-200">
                      {getTypeLabel(tx.transaction_type)}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-200">
                      {tx.bookmaker?.name || tx.bookmaker_id}
                    </td>
                    <td className="px-4 py-3 text-sm font-medium text-white">
                      {tx.amount} {tx.currency}
                    </td>
                    <td className="px-4 py-3 text-sm">
                      <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${getStatusColor(tx.status)} ${getStatusBorder(tx.status)}`}>
                        {getStatusLabel(tx.status)}
                      </span>
                      {/* Motif de rejet : affiche UNIQUEMENT sur une demande
                          refusee, et seulement si le serveur l'a fourni. Le
                          motif vient de `transaction_events.notes`, ecrit par
                          la RPC. RLS limite deja la lecture aux evenements des
                          transactions de l'utilisateur connecte. */}
                      {tx.status === 'rejected' && motifDeRejet(tx) && (
                        <p className="mt-1 text-xs text-danger/90 max-w-[16rem]">
                          Motif : {motifDeRejet(tx)}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-300">
                      {new Date(tx.created_at).toLocaleDateString('fr-FR')}
                    </td>
                    <td className="px-4 py-3 text-sm">
                      <Link
                        to={`/transactions/${tx.id}`}
                        className="text-electric-500 font-medium hover:underline"
                      >
                        Détails
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </PageShell>
  );
}
