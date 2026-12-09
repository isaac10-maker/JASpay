import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { invokeEdge } from '../lib/edgeFunctions';
import BackButton from '../components/BackButton';

const STATUS_LABELS = {
  pending: 'En attente',
  processing: 'En cours de traitement',
  awaiting_user_action: 'Action utilisateur requise',
  completed: 'Validée',
  rejected: 'Rejetée',
  cancelled: 'Annulée',
};

const STATUS_COLORS = {
  pending: 'bg-electric-500/10 text-electric-400 border border-electric-500/30',
  processing: 'bg-electric-500/10 text-electric-400 border border-electric-500/30',
  awaiting_user_action: 'bg-orange-500/15 text-orange-400 border border-orange-500/30',
  completed: 'bg-success-600/15 text-success-500 border border-success-600/30',
  rejected: 'bg-danger/50 text-danger border border-danger/40',
  cancelled: 'bg-white/5 text-gray-300 border border-white/10',
};

export default function AdminTransactions() {
  const navigate = useNavigate();
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [isAgentView, _setIsAgentView] = useState(false);
  // Identifiant de la transaction en cours de traitement : desactive les
  // boutons de CETTE ligne et empeche un double clic.
  const [enCours, setEnCours] = useState(null);
  // Rejet : on demande le motif dans un champ dedie plutot que dans
  // `window.prompt`, qui ne se met pas en forme, ne se valide pas et ne
  // signale pas proprement l'absence de motif.
  const [rejetPour, setRejetPour] = useState(null);
  const [motifRejet, setMotifRejet] = useState('');
  // Avertissement (et non erreur) : le serveur a repondu quelque chose
  // d'ambigue, mais l'etat a ete relu en base. Ce n'est PAS un refus.
  const [avertissement, setAvertissement] = useState('');

  useEffect(() => {
    loadTransactions();
  }, [filterStatus, isAgentView]);

  const loadTransactions = async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (filterStatus !== 'all') params.set('status', filterStatus);

      const { data, error: err } = await invokeEdge(
        'jaspay-agent',
        `/api/agent/transactions?${params}`,
        'GET'
      );

      if (err) {
        if (err.status === 401 || err.status === 403) {
          navigate('/login', { replace: true });
          return;
        }
        throw new Error(err.message || 'Erreur lors du chargement des transactions.');
      }

      setTransactions(data.transactions || []);
    } catch (err) {
      setError(err.message || 'Erreur inattendue.');
    } finally {
      setLoading(false);
    }
  };

  /**
   * Traitement d'une transaction.
   *
   * Le message affiche vient de l'Edge, qui distingue desormais chaque cause :
   * deja traitee (409), non assignee (403), introuvable (404), statut invalide
   * (400), panne serveur (500). Aucun repli generique ne masque plus le vrai
   * motif : c'etait precisement le defaut — « Revocation refusee » s'affichait
   * pour n'importe quelle situation, y compris un succes.
   */
  const handleProcess = async (txId, newStatus, notes) => {
    if (enCours) return;
    setEnCours(txId);
    // On efface les messages precedents : un ancien succes ou une ancienne
    // erreur ne doit pas rester affiche apres une nouvelle operation.
    setError('');
    setSuccess('');
    setAvertissement('');
    try {
      const { error: err } = await invokeEdge(
        'jaspay-agent',
        `/api/agent/transactions/${txId}/process`,
        'POST',
        { new_status: newStatus, notes }
      );

      if (err) {
        // -------------------------------------------------------------------
        // RESULTAT AMBIGU : LA BASE A PEUT-ETRE CHANGE
        // -------------------------------------------------------------------
        // L'Edge a recu plusieurs lignes pour une seule operation. Le statut
        // reel a alors ete relu en base et joint a la reponse. Afficher une
        // banniere ROUGE ici serait faux si la transition a bien eu lieu :
        // c'est exactement l'incoherence « statut Validée + bannière refus ».
        //
        // On affiche donc un avertissement neutre, et on recharge pour
        // montrer le statut de la base. On ne masque rien : l'utilisateur
        // sait que le serveur a repondu quelque chose d'anormal.
        // -------------------------------------------------------------------
        // STATUT DEJA IDENTIQUE (SAME_STATUS)
        // -------------------------------------------------------------------
        // L'agent a demande un statut que la transaction possede deja. La base
        // n'a rien modifie : ni evenement, ni notification. Ce n'est PAS un
        // rejet financier, donc surtout pas une banniere rouge : afficher
        // « echec » ferait croire a une erreur et pousserait l'agent a
        // recliquer. On informe, sans alarmer, et on relit la base.
        if (err.code === 'SAME_STATUS') {
          setAvertissement(
            err.message ||
              'Cette transaction possède déjà ce statut. Aucune modification n’a été nécessaire.'
          );
          setSuccess('');
          setRejetPour(null);
          setMotifRejet('');
          await loadTransactions();
          return;
        }

        if (err.code === 'AMBIGUOUS_RESULT') {
          setAvertissement(
            err.message ||
              'Le serveur a renvoyé un résultat incohérent. Le statut affiché a été relu depuis la base.'
          );
          setSuccess('');
          setRejetPour(null);
          setMotifRejet('');
          await loadTransactions();
          return;
        }
        throw new Error(err.message || 'Le traitement a échoué.');
      }

      setSuccess(
        newStatus === 'completed'
          ? 'Transaction validée avec succès.'
          : newStatus === 'processing'
            ? 'Transaction prise en charge.'
            : newStatus === 'rejected'
              ? 'Transaction refusée.'
              : 'Transaction mise à jour.'
      );
      setAvertissement('');
      setRejetPour(null);
      setMotifRejet('');
      // Rechargement depuis le serveur : le statut affiche est celui de la
      // base, pas celui qu'on espere.
      await loadTransactions();
    } catch (err) {
      setError(err.message || 'Une erreur inattendue est survenue.');
    } finally {
      setEnCours(null);
    }
  };

  const STATUS_OPTIONS = [
    { value: 'processing', label: 'En cours' },
    { value: 'completed', label: 'Valider' },
    { value: 'rejected', label: 'Rejeter' },
    { value: 'cancelled', label: 'Annuler' },
  ];

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <span className="text-white font-medium">Chargement…</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <BackButton to="/admin" label="Retour au tableau de bord" className="mb-1" />
      <div className="flex flex-col md:flex-row md:items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">
            {isAgentView ? 'Mes opérations assignées' : 'Toutes les transactions'}
          </h1>
          <p className="text-gray-300">
            Gérez et traitez les demandes de dépôt et de retrait.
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

      {/* role="alert" : le message d'echec doit etre annonce immediatement.
          Il decrit une cause precise (deja traitee, non assignee, panne) et
          n'est plus un texte generique. */}
      {error && (
        <div role="alert" className="p-3 bg-danger/20 border border-danger/40 text-danger text-sm rounded-lg flex items-start justify-between gap-3">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="shrink-0 opacity-60 hover:opacity-100" aria-label="Fermer le message">×</button>
        </div>
      )}

      {success && (
        <div role="status" className="p-3 bg-success-600/20 border border-success-600/40 text-success-500 text-sm rounded-lg">
          {success}
        </div>
      )}

      {/* Avertissement : ni succes, ni refus. Il signale une reponse serveur
          anormale dont les consequences ont ete relues en base. */}
      {avertissement && (
        <div role="status" className="p-3 bg-orange-500/15 border border-orange-500/40 text-orange-300 text-sm rounded-lg flex items-start justify-between gap-3">
          <span>{avertissement}</span>
          <button type="button" onClick={() => setAvertissement('')} className="shrink-0 opacity-60 hover:opacity-100" aria-label="Fermer l’avertissement">×</button>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-white/5">
              <th className="px-4 py-3 text-sm font-medium text-gray-300 border-b border-white/20">Référence</th>
              <th className="px-4 py-3 text-sm font-medium text-gray-300 border-b border-white/20">Utilisateur</th>
              <th className="px-4 py-3 text-sm font-medium text-gray-300 border-b border-white/20">Type</th>
              <th className="px-4 py-3 text-sm font-medium text-gray-300 border-b border-white/20">Bookmaker</th>
              <th className="px-4 py-3 text-sm font-medium text-gray-300 border-b border-white/20">Montant</th>
              <th className="px-4 py-3 text-sm font-medium text-gray-300 border-b border-white/20">Statut</th>
              <th className="px-4 py-3 text-sm font-medium text-gray-300 border-b border-white/20">Actions</th>
            </tr>
          </thead>
          <tbody>
            {transactions.length === 0 ? (
              <tr>
                <td colSpan="7" className="px-4 py-8 text-center text-gray-400">
                  Aucune transaction trouvée.
                </td>
              </tr>
            ) : (
              transactions.map((tx) => (
                <tr key={tx.id} className="border-b border-white/10 hover:bg-white/5">
                  <td className="px-4 py-3 text-sm font-mono text-white">
                    {tx.transaction_reference}
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-200">
                    {tx.user?.email || 'Inconnu'}
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-200">
                    {tx.transaction_type === 'deposit' ? 'Dépôt' : 'Retrait'}
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-200">
                    {tx.bookmaker?.name || tx.bookmaker_id}
                  </td>
                  <td className="px-4 py-3 text-sm font-medium text-white">
                    {tx.amount} {tx.currency}
                  </td>
                  <td className="px-4 py-3 text-sm">
                    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${STATUS_COLORS[tx.status]}`}>
                      {STATUS_LABELS[tx.status]}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm">
                    {/* Les actions affichees correspondent aux transitions
                        REELLEMENT autorisees. Sur un etat final, aucune action
                        n'est proposee : la RPC les refuserait de toute facon,
                        et un bouton qui echoue toujours est un piege. */}
                    {['pending', 'processing'].includes(tx.status) ? (
                      <div className="flex flex-wrap gap-2 items-center">
                        <button
                          onClick={() => handleProcess(tx.id, 'processing', '')}
                          className="text-xs text-blue-400 hover:text-blue-300 font-medium disabled:opacity-40 disabled:cursor-not-allowed"
                          disabled={tx.status === 'processing' || enCours === tx.id}
                        >
                          En cours
                        </button>
                        <button
                          onClick={() => handleProcess(tx.id, 'completed', null)}
                          className="text-xs text-green-400 hover:text-green-300 font-medium disabled:opacity-40 disabled:cursor-not-allowed"
                          disabled={enCours === tx.id}
                        >
                          {enCours === tx.id ? 'Traitement…' : 'Valider'}
                        </button>
                        <button
                          onClick={() => {
                            setRejetPour(tx.id);
                            setMotifRejet('');
                            setError('');
                            setSuccess('');
                          }}
                          className="text-xs text-danger hover:text-danger/80 font-medium disabled:opacity-40 disabled:cursor-not-allowed"
                          disabled={enCours === tx.id}
                        >
                          Rejeter
                        </button>
                        {rejetPour === tx.id && (
                          <div className="w-full mt-2 flex flex-col sm:flex-row gap-2">
                            <input
                              type="text"
                              className="input-field flex-1 text-xs"
                              placeholder="Motif du rejet (obligatoire)"
                              value={motifRejet}
                              onChange={(e) => setMotifRejet(e.target.value)}
                              aria-label="Motif du rejet"
                              autoFocus
                            />
                            <button
                              type="button"
                              onClick={() => {
                                // Le motif est exige : la RPC le refuse aussi,
                                // mais l'interface doit le dire avant l'appel.
                                if (!motifRejet.trim()) {
                                  setError('Un motif est obligatoire pour refuser une transaction.');
                                  return;
                                }
                                handleProcess(tx.id, 'rejected', motifRejet.trim());
                              }}
                              disabled={enCours === tx.id}
                              className="text-xs font-medium px-3 py-2 rounded-lg bg-danger/20 border border-danger/40 text-danger hover:bg-danger/30 disabled:opacity-40"
                            >
                              Confirmer le refus
                            </button>
                            <button
                              type="button"
                              onClick={() => { setRejetPour(null); setMotifRejet(''); }}
                              className="text-xs px-3 py-2 rounded-lg border border-white/20 text-gray-300 hover:bg-white/5"
                            >
                              Annuler
                            </button>
                          </div>
                        )}
                      </div>
                    ) : (
                      <span className="text-xs text-gray-400">Déjà traité</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-6 p-4 bg-white/5 rounded-lg text-sm text-gray-300">
        <p className="font-medium text-white mb-2">Règles de traitement</p>
        <ul className="list-disc list-inside space-y-1">
          <li>Une transaction déjà validée, rejetée ou annulée ne peut plus être modifiée.</li>
          <li>Le rejet nécessite un motif explicite.</li>
          <li>Toute action est journalisée dans l'historique des événements.</li>
          <li>Un agent ne peut traiter que les transactions qui lui sont assignées (sauf administrateur).</li>
        </ul>
      </div>
    </div>
  );
}
