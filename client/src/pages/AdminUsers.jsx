import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { invokeEdge } from '../lib/edgeFunctions';
import BackButton from '../components/BackButton';

// Taille de page. Alignee sur la valeur plafond de l'Edge (LIST_MAX_LIMIT),
// qui refuse au-dela et ramene silencieusement a 200.
const PAGE_SIZE = 200;

// Garde-fou : 200 pages x 200 lignes = 40 000 comptes. Au-dela, on s'arrete et
// on le signale, plutot que de boucler indefiniment sur un serveur qui
// repeterait la meme page.
const MAX_PAGES = 200;

export default function AdminUsers() {
  const navigate = useNavigate();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [search, setSearch] = useState('');
  const [filterRole, setFilterRole] = useState('all');
  const [filterActive, setFilterActive] = useState('all');
  const [viewingUserId, setViewingUserId] = useState(null);
  const [userDetail, setUserDetail] = useState(null);
  // Renseigne quand la liste recuperee est plus courte que le total annonce
  // par le serveur : la page le dit au lieu d'afficher une liste incomplete.
  const [tronque, setTronque] = useState(null);

  // Evite d'ecrire dans l'etat apres demontage du composant : les chargements
  // pagines peuvent durer plusieurs allers-retours.
  const monte = useRef(true);
  useEffect(() => {
    monte.current = true;
    return () => {
      monte.current = false;
    };
  }, []);

  const ROLES = ['super_admin', 'admin', 'agent', 'moderator', 'user'];

  // NOTE : une fonction `getToken` lisait ici `supabase.auth.getSession()`
  // sans que `supabase` soit importé dans ce fichier. Tout appel aurait levé
  // une ReferenceError. Elle était de toute façon inutile : `invokeEdge`
  // attache lui-même le jeton de la session à chaque requête. Supprimée
  // plutôt que réparée, pour ne pas laisser deux sources d'authentification.

  useEffect(() => {
    loadUsers();
  }, [search, filterRole, filterActive]);

  // Chargement pagine.
  //
  // L'Edge plafonne `limit` a 200 et son defaut est de 50. Sans `limit` ni
  // `offset`, cette page n'affichait donc que les 50 utilisateurs les plus
  // recents, sans le dire : un administrateur croyait voir l'annuaire complet.
  // C'est exactement le defaut corrige dans AdminAgents ; le mecanisme est
  // repris ici a l'identique plutot que reinvente.
  //
  // Le total vient de `count`, calcule par le serveur APRES application du
  // filtre. On compare le nombre de lignes obtenu a ce total : s'il est
  // inferieur, on l'affiche au lieu de laisser croire a une liste complete.
  const loadUsers = async () => {
    setLoading(true);
    setError('');
    setTronque(null);

    try {
      const parId = new Map();
      let totalAnnonce = null;
      let plafondAtteint = false;
      let offset = 0;
      let pages = 0;

      for (;;) {
        const params = new URLSearchParams();
        if (search) params.set('search', search);
        if (filterRole !== 'all') params.set('role', filterRole);
        if (filterActive !== 'all') params.set('is_active', filterActive);
        params.set('limit', String(PAGE_SIZE));
        params.set('offset', String(offset));

        const { data, error: err } = await invokeEdge(
          'jaspay-admin-users',
          `/api/admin/users?${params}`,
          'GET'
        );

        if (err) {
          if (err.status === 401 || err.status === 403) {
            navigate('/login', { replace: true });
            return;
          }
          throw new Error(err.message || 'Erreur lors du chargement des utilisateurs.');
        }

        const lot = Array.isArray(data?.users) ? data.users : [];
        if (totalAnnonce === null && typeof data?.count === 'number') {
          totalAnnonce = data.count;
        }

        // Deduplication par identifiant serveur : une page peut se recouper
        // avec la precedente si des lignes sont inserees pendant le parcours.
        for (const u of lot) {
          if (!parId.has(u.id)) parId.set(u.id, u);
        }

        pages += 1;
        offset += lot.length;

        if (lot.length < PAGE_SIZE) break;
        if (totalAnnonce !== null && offset >= totalAnnonce) break;
        if (pages >= MAX_PAGES) {
          plafondAtteint = true;
          break;
        }
      }

      if (!monte.current) return;

      setUsers(Array.from(parId.values()));

      if (totalAnnonce !== null && (plafondAtteint || parId.size < totalAnnonce)) {
        setTronque({
          affichees: parId.size,
          annoncees: totalAnnonce,
          plafond: plafondAtteint,
        });
      }
    } catch (err) {
      if (monte.current) setError(err.message || 'Erreur inattendue.');
    } finally {
      if (monte.current) setLoading(false);
    }
  };

  const loadUserDetail = async (userId) => {
    try {
      const { data, error: err } = await invokeEdge(
        'jaspay-admin-users',
        `/api/admin/users/${userId}`,
        'GET'
      );

      if (err) throw new Error(err.message || 'Erreur lors du chargement du profil.');
      setUserDetail(data);
    } catch (err) {
      setError(err.message || 'Erreur lors du chargement du profil.');
    }
  };

  const handleSuspend = async (userId, email) => {
    if (!window.confirm(`Voulez-vous vraiment suspendre le compte ${email} ?`)) return;
    try {
      const { error: err } = await invokeEdge(
        'jaspay-admin-users',
        `/api/admin/users/${userId}/suspend`,
        'POST'
      );

      if (err) throw new Error(err.message || 'Erreur lors de la suspension.');
      setSuccess('Compte suspendu.');
      setError('');
      await loadUsers();
    } catch (err) {
      setError(err.message || 'Erreur inattendue.');
    }
  };

  const handleReactivate = async (userId, email) => {
    if (!window.confirm(`Voulez-vous vraiment réactiver le compte ${email} ?`)) return;
    try {
      const { error: err } = await invokeEdge(
        'jaspay-admin-users',
        `/api/admin/users/${userId}/reactivate`,
        'POST'
      );

      if (err) throw new Error(err.message || 'Erreur lors de la réactivation.');
      setSuccess('Compte réactivé.');
      setError('');
      await loadUsers();
    } catch (err) {
      setError(err.message || 'Erreur inattendue.');
    }
  };

  const handleDelete = async (userId, email) => {
    if (!window.confirm(`ATTENTION : Voulez-vous vraiment supprimer définitivement le compte ${email} ? Cette action est irréversible.`)) return;
    try {
      const { error: err } = await invokeEdge(
        'jaspay-admin-users',
        `/api/admin/users/${userId}`,
        'DELETE'
      );

      if (err) throw new Error(err.message || 'Erreur lors de la suppression.');
      setSuccess('Compte supprimé.');
      setError('');
      setViewingUserId(null);
      setUserDetail(null);
      await loadUsers();
    } catch (err) {
      setError(err.message || 'Erreur inattendue.');
    }
  };

  const handleAssignRole = async (userId, role) => {
    try {
      const { error: err } = await invokeEdge(
        'jaspay-admin-users',
        `/api/admin/users/${userId}/roles`,
        'POST',
        { role }
      );

      if (err) throw new Error(err.message || 'Erreur lors de l\'attribution du rôle.');
      setSuccess('Rôle attribué.');
      setError('');
      await loadUsers();
      if (viewingUserId === userId) await loadUserDetail(userId);
    } catch (err) {
      setError(err.message || 'Erreur inattendue.');
    }
  };

  const handleRevokeRole = async (userId, role) => {
    try {
      const { error: err } = await invokeEdge(
        'jaspay-admin-users',
        `/api/admin/users/${userId}/roles/${role}`,
        'DELETE'
      );

      if (err) throw new Error(err.message || 'Erreur lors de la révocation du rôle.');
      setSuccess('Rôle révoqué.');
      setError('');
      await loadUsers();
      if (viewingUserId === userId) await loadUserDetail(userId);
    } catch (err) {
      setError(err.message || 'Erreur inattendue.');
    }
  };

  const ROLE_LABELS = {
    super_admin: 'Super Administrateur',
    admin: 'Administrateur',
    agent: 'Agent',
    moderator: 'Modérateur',
    user: 'Utilisateur',
  };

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
          <h1 className="text-2xl font-bold text-white">Gestion des utilisateurs</h1>
          <p className="text-gray-300">
            Consultez et gérez les comptes inscrits sur JASpay.
          </p>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-3 bg-danger/20 border border-danger/40 text-danger text-sm rounded-lg">
          {error}
        </div>
      )}

      {/* Liste partielle : on le dit, on ne laisse pas croire a un annuaire complet. */}
      {tronque && (
        <div role="alert" className="p-3 bg-amber-500/20 border border-amber-500/40 text-amber-200 text-sm rounded-lg">
          Liste potentiellement incomplète : {tronque.affichees} utilisateur(s) affiché(s)
          {' '}pour {tronque.annoncees} annoncé(s) par le serveur.
          {tronque.plafond
            ? ' Le nombre maximal de pages a été atteint.'
            : ' Le total dépasse ce qui a pu être chargé.'}
          {' '}Affinez la recherche ou les filtres pour réduire le volume.
        </div>
      )}

      {success && (
        <div className="p-3 bg-success-600/20 border border-success-600/40 text-success-500 text-sm rounded-lg">
          {success}
        </div>
      )}

      {/* Filtres */}
      <div className="card p-4">
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="flex-1">
            <label className="block text-sm font-medium text-gray-200 mb-1">Recherche</label>
            <input
              type="text"
              className="input-field w-full"
              placeholder="Email, référence…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="flex-1">
            <label className="block text-sm font-medium text-gray-200 mb-1">Rôle</label>
            <select
              className="input-field w-full"
              value={filterRole}
              onChange={(e) => setFilterRole(e.target.value)}
            >
              <option value="all">Tous les rôles</option>
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </select>
          </div>
          <div className="flex-1">
            <label className="block text-sm font-medium text-gray-200 mb-1">Statut</label>
            <select
              className="input-field w-full"
              value={filterActive}
              onChange={(e) => setFilterActive(e.target.value)}
            >
              <option value="all">Tous les statuts</option>
              <option value="true">Actifs</option>
              <option value="false">Suspendus</option>
            </select>
          </div>
        </div>
      </div>

      {/* Liste des utilisateurs */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-white/5">
              <th className="px-4 py-3 text-sm font-medium text-gray-300 border-b border-white/20">Email</th>
              <th className="px-4 py-3 text-sm font-medium text-gray-300 border-b border-white/20">Rôles</th>
              <th className="px-4 py-3 text-sm font-medium text-gray-300 border-b border-white/20">Statut</th>
              <th className="px-4 py-3 text-sm font-medium text-gray-300 border-b border-white/20">Créé le</th>
              <th className="px-4 py-3 text-sm font-medium text-gray-300 border-b border-white/20">Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.length === 0 ? (
              <tr>
                <td colSpan="5" className="px-4 py-8 text-center text-gray-400">
                  Aucun utilisateur trouvé.
                </td>
              </tr>
            ) : (
              users.map((u) => (
                <tr key={u.id} className="border-b border-white/10 hover:bg-white/5">
                  <td className="px-4 py-3 text-sm text-gray-200">
                    {u.email}
                  </td>
                  <td className="px-4 py-3 text-sm">
                    {(u.roles || []).map((r) => (
                      <span key={r} className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold border ${
                        r === 'super_admin' ? 'border-red-500/30 text-red-400 bg-red-500/15' :
                        r === 'admin' ? 'border-blue-500/30 text-blue-400 bg-blue-500/15' :
                        r === 'agent' ? 'border-electric-500/30 text-electric-500 bg-electric-500/10' :
                        r === 'moderator' ? 'border-yellow-500/30 text-yellow-400 bg-yellow-500/15' :
                        'border-white/10 text-gray-300 bg-white/5'
                      }`}
                    >
                      {ROLE_LABELS[r]}
                    </span>
                    ))}
                  </td>
                  <td className="px-4 py-3 text-sm">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold ${
                      u.is_active ? 'bg-success-600/15 text-success-500 border border-success-600/30' :
                      'bg-red-500/15 text-red-400 border border-red-500/30'
                    }`}
                    >
                      {u.is_active ? 'Actif' : 'Suspendu'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-300">
                    {new Date(u.created_at).toLocaleDateString('fr-FR')}
                  </td>
                  <td className="px-4 py-3 text-sm">
                    <button
                      onClick={() => {
                        setViewingUserId(u.id);
                        loadUserDetail(u.id);
                      }}
                      className="text-xs text-electric-500 hover:text-electric-400 font-medium mr-3"
                    >
                      Voir
                    </button>
                    {u.is_active ? (
                      <button
                        onClick={() => handleSuspend(u.id, u.email)}
                        className="text-xs text-orange-400 hover:text-orange-300 font-medium mr-3"
                      >
                        Suspendre
                      </button>
                    ) : (
                      <button
                        onClick={() => handleReactivate(u.id, u.email)}
                        className="text-xs text-green-400 hover:text-green-300 font-medium mr-3"
                      >
                        Réactiver
                      </button>
                    )}
                    {u.roles?.includes('super_admin') ? null : (
                      <button
                        onClick={() => handleDelete(u.id, u.email)}
                        className="text-xs text-danger hover:text-danger/80 font-medium"
                      >
                        Supprimer
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Détail utilisateur */}
      {viewingUserId && userDetail && (
        <div className="card p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-white">Détail du compte</h2>
            <button
              onClick={() => setViewingUserId(null)}
              className="text-sm text-gray-400 hover:text-gray-200"
            >
              Fermer
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-3">
              <p className="text-sm font-semibold text-gray-400 uppercase">Email</p>
              <p className="text-sm text-gray-200">{userDetail.user.email}</p>

              <p className="text-sm font-semibold text-gray-400 uppercase mt-4">Statut</p>
              <p className={`text-sm font-medium ${
                userDetail.user.is_active ? 'text-green-400' : 'text-red-400'
              }`}>
                {userDetail.user.is_active ? 'Actif' : 'Suspendu'}
              </p>

              <p className="text-sm font-semibold text-gray-400 uppercase mt-4">Rôles</p>
              <div className="flex flex-wrap gap-2">
                {(userDetail.user.roles || []).map((r) => (
                  <span key={r} className="text-xs font-semibold px-2 py-1 rounded bg-white/10 text-gray-200">
                    {ROLE_LABELS[r]}
                  </span>
                ))}
              </div>

              <p className="text-sm font-semibold text-gray-400 uppercase mt-4">Dates</p>
              <p className="text-sm text-gray-200">
                Inscrit le {new Date(userDetail.user.created_at).toLocaleDateString('fr-FR')}
              </p>
            </div>

            <div className="space-y-3">
              <p className="text-sm font-semibold text-gray-400 uppercase">Dernières transactions</p>
              {(userDetail.transactions || []).length === 0 ? (
                <p className="text-sm text-gray-400 italic">Aucune transaction.</p>
              ) : (
                <div className="space-y-2">
                  {userDetail.transactions.map((tx) => (
                    <div key={tx.transaction_reference} className="flex justify-between items-center py-2 border-b border-white/10 text-sm">
                      <span className="font-mono text-white">{tx.transaction_reference}</span>
                      <span className="text-gray-300">{tx.transaction_type === 'deposit' ? 'Dépôt' : 'Retrait'} — {tx.amount} {tx.currency}</span>
                      <span className="text-xs font-medium text-gray-400">{tx.status}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="mt-6 pt-6 border-t border-white/10">
            <h3 className="text-sm font-bold text-white mb-3">Gestion des rôles</h3>
            <div className="space-y-2">
              {ROLES.map((r) => {
                const hasRole = (userDetail.user.roles || []).includes(r);
                return (
                  <div key={r} className="flex items-center justify-between p-3 bg-white/5 rounded-lg">
                    <span className="text-sm text-gray-200">{ROLE_LABELS[r]}</span>
                    <div className="flex items-center gap-2">
                      {hasRole ? (
                        <button
                          onClick={() => handleRevokeRole(userDetail.user.id, r)}
                          className="text-xs text-danger hover:text-danger/80 font-medium"
                          disabled={r === 'super_admin' && !userDetail.user.roles.includes('super_admin')}
                        >
                          Révoquer
                        </button>
                      ) : (
                        <button
                          onClick={() => handleAssignRole(userDetail.user.id, r)}
                          className="text-xs text-electric-500 hover:text-electric-400 font-medium"
                        >
                          Attribuer
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-6 pt-6 border-t border-white/10">
            {userDetail.user.is_active ? (
              <button
                onClick={() => handleSuspend(userDetail.user.id, userDetail.user.email)}
                className="btn-danger"
              >
                Suspendre le compte
              </button>
            ) : (
              <button
                onClick={() => handleReactivate(userDetail.user.id, userDetail.user.email)}
                className="btn-success"
              >
                Réactiver le compte
              </button>
            )}
            {!userDetail.user.roles.includes('super_admin') && (
              <button
                onClick={() => handleDelete(userDetail.user.id, userDetail.user.email)}
                className="btn-danger ml-3"
              >
                Supprimer le compte
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
