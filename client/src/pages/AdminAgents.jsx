import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { invokeEdge } from '../lib/edgeFunctions';
import BackButton from '../components/BackButton';

/**
 * AdminAgents — onglet « Agents et rôles ».
 *
 * DIAGNOSTIC (2026-12-04)
 * Le menu de AdminLayout déclarait { path: '/admin/agents' } mais App.jsx ne
 * déclarait aucune <Route path="admin/agents">. Le clic tombait donc sur la
 * route joker <Route path="*" element={<Navigate to="/" replace />} />, d'où
 * le retour à l'accueil. La page n'existait pas : elle est créée ici.
 *
 * PRINCIPE : cette page ne réinvente rien.
 *  - elle lit les utilisateurs par la MÊME Edge que « Utilisateurs »,
 *    GET /api/admin/users?role=…, qui interroge la table user_roles ;
 *  - l'attribution et la révocation passent par les mêmes routes
 *    POST /api/admin/users/:id/roles et DELETE /api/admin/users/:id/roles/:role ;
 *  - les rôles affichés viennent du serveur (champ `roles` renvoyé par l'Edge),
 *    jamais d'une valeur saisie ou mémorisée côté client.
 *
 * Aucun accès direct à user_roles depuis le navigateur : tout passe par l'Edge,
 * qui vérifie les droits de l'appelant et applique la garde du dernier super
 * administrateur.
 *
 * PAGINATION — pourquoi elle est nécessaire
 * L'Edge plafonne `limit` à 200 (LIST_MAX_LIMIT) et renvoie `count`, le total
 * FILTRÉ calculé côté serveur. Demander 100 par rôle sans regarder `count`
 * afficherait silencieusement une liste incomplète. On pagine donc par curseur
 * d'offset et on compare le nombre de lignes obtenu au total annoncé.
 *
 * PERMISSIONS — pourquoi la révocation est réservée au super_admin
 * L'Edge refuse de son côté la révocation d'un super_admin par un admin
 * (code CANNOT_REVOKE_SUPER_ADMIN) : le contrôle serveur existe et reste la
 * référence. L'interface ne fait que ne pas proposer une action qui serait
 * refusée. Masquer un bouton n'a jamais protégé quoi que ce soit.
 */

const ROLE_LABELS = {
  super_admin: 'Super Administrateur',
  admin: 'Administrateur',
  agent: 'Agent',
  moderator: 'Modérateur',
  user: 'Utilisateur',
};

// Rôles que cet onglet sait attribuer. Volontairement limité aux rôles de
// terrain : nommer un administrateur se fait dans « Utilisateurs », et
// super_admin n'est proposé nulle part ici.
const ATTRIBUABLES = ['agent', 'moderator'];

// Rôles listés dans cet onglet.
const ROLES_AFFICHES = ['agent', 'moderator', 'admin'];

// Rôles révocables depuis cet onglet. super_admin en est exclu : sa révocation
// relève de « Utilisateurs », où l'Edge applique la garde du dernier SA.
const REVOCABLES = ['agent', 'moderator', 'admin'];

const ROLE_BADGE = {
  agent: 'border-electric-500/30 text-electric-500 bg-electric-500/10',
  moderator: 'border-warning/30 text-warning bg-warning/10',
  admin: 'border-success-600/30 text-success-500 bg-success-600/10',
  super_admin: 'border-danger/30 text-danger bg-danger/10',
  user: 'border-white/20 text-white/60 bg-white/5',
};

const PAGE_SIZE = 200;          // = LIST_MAX_LIMIT côté Edge
const MAX_PAGES = 25;           // garde-fou : 5 000 lignes par rôle au maximum
const MESSAGE_DUREE_MS = 5000;

export default function AdminAgents() {
  const navigate = useNavigate();
  const { userRoles } = useAuth();

  const isSuperAdmin = Array.isArray(userRoles) && userRoles.includes('super_admin');

  const [agents, setAgents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [search, setSearch] = useState('');
  // Un seul verrou pour toutes les écritures : empêche deux clics rapides de
  // lancer deux appels concurrents sur le même utilisateur.
  const [busyUserId, setBusyUserId] = useState(null);
  // Signalement explicite d'une liste partielle : jamais silencieux.
  const [tronque, setTronque] = useState(null);

  // Évite un setState après démontage (avertissement React, et fuite mineure).
  const monte = useRef(true);
  useEffect(() => {
    monte.current = true;
    return () => {
      monte.current = false;
    };
  }, []);

  // Timer du message de succès, nettoyé pour ne pas écrire après démontage.
  const timerSucces = useRef(null);
  useEffect(() => () => {
    if (timerSucces.current) clearTimeout(timerSucces.current);
  }, []);

  /** Renvoie true si la session est jugée invalide (401/403). */
  const sessionInvalide = (err) => err && (err.status === 401 || err.status === 403);

  const loadAgents = useCallback(async () => {
    setLoading(true);
    setError('');
    setTronque(null);
    try {
      const parId = new Map();
      let totalAnnonce = 0;
      let plafondAtteint = false;

      for (const role of ROLES_AFFICHES) {
        let offset = 0;
        let pages = 0;
        let totalRole = null;

        // Boucle de pagination : on s'arrête quand la page est incomplète,
        // quand le total annoncé est atteint, ou au garde-fou.
        for (;;) {
          const { data, error: err } = await invokeEdge(
            'jaspay-admin-users',
            `/api/admin/users?role=${role}&limit=${PAGE_SIZE}&offset=${offset}`,
            'GET'
          );

          if (err) {
            if (sessionInvalide(err)) {
              navigate('/login', { replace: true });
              return;
            }
            throw new Error(err.message || 'Erreur lors du chargement des rôles.');
          }

          const lot = Array.isArray(data?.users) ? data.users : [];
          if (totalRole === null && typeof data?.count === 'number') totalRole = data.count;

          // Déduplication : la clé est l'id serveur, jamais une valeur locale.
          for (const u of lot) {
            if (!parId.has(u.id)) {
              parId.set(u.id, { ...u, roles: Array.isArray(u.roles) ? [...u.roles] : [] });
            }
          }

          pages += 1;
          offset += lot.length;

          // Page incomplète : fin du rôle.
          if (lot.length < PAGE_SIZE) break;
          // Total annoncé atteint : fin du rôle.
          if (totalRole !== null && offset >= totalRole) break;
          // Garde-fou.
          if (pages >= MAX_PAGES) {
            plafondAtteint = true;
            break;
          }
        }

        if (totalRole !== null) totalAnnonce += totalRole;
      }

      if (!monte.current) return;

      const liste = Array.from(parId.values()).sort((a, b) =>
        (a.email || '').localeCompare(b.email || '')
      );
      setAgents(liste);

      // Signalement honnête d'une liste partielle. Le total annoncé est la somme
      // des totaux par rôle ; la liste dédupliquée peut être plus courte qu'un
      // utilisateur portant deux rôles, ce qui est normal. On ne signale
      // donc que le cas où l'on n'a manifestement pas tout récupéré.
      if (plafondAtteint || parId.size < totalAnnonce) {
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
  }, [navigate]);

  useEffect(() => {
    loadAgents();
  }, [loadAgents]);

  // Après une modification, on relit depuis le serveur : c'est ce qui garantit
  // que l'affichage reflète user_roles et non un état optimiste local.
  const apresModification = async (message) => {
    if (timerSucces.current) clearTimeout(timerSucces.current);
    setSuccess(message);
    await loadAgents();
    if (!monte.current) return;
    timerSucces.current = setTimeout(() => {
      if (monte.current) setSuccess('');
    }, MESSAGE_DUREE_MS);
  };

  const handleAssign = async (userId, role, email) => {
    if (busyUserId) return;             // protection contre les doubles clics
    setBusyUserId(userId);
    setError('');
    setSuccess('');
    try {
      const { error: err } = await invokeEdge(
        'jaspay-admin-users',
        `/api/admin/users/${userId}/roles`,
        'POST',
        { role }
      );
      if (err) {
        if (sessionInvalide(err)) {
          navigate('/login', { replace: true });
          return;
        }
        throw new Error(err.message || 'Attribution impossible.');
      }
      await apresModification(
        `Rôle « ${ROLE_LABELS[role] || role} » attribué à ${email || 'cet utilisateur'}.`
      );
    } catch (err) {
      if (monte.current) setError(err.message || 'Erreur inattendue.');
    } finally {
      if (monte.current) setBusyUserId(null);
    }
  };

  const handleRevoke = async (userId, role, email) => {
    if (busyUserId) return;             // protection contre les doubles clics

    // Confirmation avant une action difficilement réversible : l'attribution se
    // refait en un clic, pas la révocation, qui coupe l'accès d'une personne.
    const libelle = ROLE_LABELS[role] || role;
    const cible = email || 'cet utilisateur';
    if (!window.confirm(`Révoquer le rôle « ${libelle} » à ${cible} ?`)) return;

    setBusyUserId(userId);
    setError('');
    setSuccess('');
    try {
      const { error: err } = await invokeEdge(
        'jaspay-admin-users',
        `/api/admin/users/${userId}/roles/${role}`,
        'DELETE'
      );
      if (err) {
        if (sessionInvalide(err)) {
          navigate('/login', { replace: true });
          return;
        }
        throw new Error(err.message || 'Révocation impossible.');
      }
      await apresModification(`Rôle « ${libelle} » révoqué à ${cible}.`);
    } catch (err) {
      if (monte.current) setError(err.message || 'Erreur inattendue.');
    } finally {
      if (monte.current) setBusyUserId(null);
    }
  };

  const terme = search.trim().toLowerCase();
  const agentsFiltres = agents.filter((u) => {
    if (!terme) return true;
    const email = (u.email || '').toLowerCase();
    const roleLisible = (u.roles || [])
      .map((r) => (ROLE_LABELS[r] || r).toLowerCase())
      .join(' ');
    return email.includes(terme) || roleLisible.includes(terme);
  });

  const compteParRole = (role) => agents.filter((u) => (u.roles || []).includes(role)).length;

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

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Agents et rôles</h1>
          <p className="text-gray-300">
            Consultez les agents, modérateurs et sous-administrateurs nommés sur la
            plateforme, et gérez leurs rôles.
          </p>
        </div>
        <button
          type="button"
          onClick={loadAgents}
          disabled={busyUserId !== null}
          className="px-4 py-2 rounded-lg border border-white/20 text-white/80 hover:bg-white/5 transition-colors text-sm disabled:opacity-40"
        >
          Actualiser
        </button>
      </div>

      {error && (
        <div role="alert" className="p-3 bg-danger/20 border border-danger/40 text-danger text-sm rounded-lg">
          {error}
        </div>
      )}

      {success && (
        <div role="status" className="p-3 bg-success-600/20 border border-success-600/40 text-success-500 text-sm rounded-lg">
          {success}
        </div>
      )}

      {tronque && (
        <div role="alert" className="p-3 bg-warning/20 border border-warning/40 text-warning text-sm rounded-lg">
          Liste potentiellement incomplète : {tronque.affichees} utilisateur(s) affiché(s)
          pour {tronque.annoncees} annoncé(s) par le serveur.
          {tronque.plafond
            ? ' Le nombre maximal de pages a été atteint.'
            : ' Le rôle dépasse la limite de chargement.'}
          {' '}Affinez la recherche ou consultez l'onglet « Utilisateurs ».
        </div>
      )}

      {/* Compteurs par rôle — calculés sur les rôles renvoyés par le serveur.
          super_admin n'est pas listé dans cet onglet : le compteur resterait à 0
          et laisserait croire à une absence, alors que ces comptes existent. */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
        {ROLES_AFFICHES.map((role) => (
          <div key={role} className="card p-4">
            <div className="text-xs text-white/50 uppercase tracking-wide">
              {ROLE_LABELS[role]}
            </div>
            <div className="text-2xl font-bold text-white mt-1">
              {compteParRole(role)}
            </div>
          </div>
        ))}
      </div>

      <div className="card p-4">
        <label htmlFor="recherche-agent" className="sr-only">
          Rechercher un agent
        </label>
        <input
          id="recherche-agent"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Rechercher par adresse e-mail ou par rôle…"
          className="w-full px-4 py-2 rounded-lg bg-white/5 border border-white/10 text-white placeholder:text-white/40 focus:outline-none focus:border-electric-500/50"
        />
      </div>

      {agentsFiltres.length === 0 ? (
        <div className="card p-8 text-center">
          <p className="text-white/60">
            {terme
              ? 'Aucun utilisateur ne correspond à cette recherche.'
              : "Aucun agent, modérateur ou sous-administrateur n'est nommé pour le moment."}
          </p>
          {!terme && (
            <p className="text-white/40 text-sm mt-2">
              L'attribution des rôles se fait depuis l'onglet « Utilisateurs », ou
              directement ci-dessous une fois un utilisateur nommé.
            </p>
          )}
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-white/5">
                <tr className="text-xs uppercase tracking-wide text-white/50">
                  <th className="px-4 py-3">Utilisateur</th>
                  <th className="px-4 py-3">Rôles</th>
                  <th className="px-4 py-3">État</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {agentsFiltres.map((u) => {
                  const roles = u.roles || [];
                  const enCours = busyUserId === u.id;
                  const autreEnCours = busyUserId !== null && !enCours;
                  return (
                    <tr key={u.id} className="border-t border-white/5">
                      <td className="px-4 py-3">
                        <div className="text-white text-sm">{u.email || '—'}</div>
                        <div className="text-white/40 text-xs font-mono">{u.id}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-2">
                          {roles.length === 0 ? (
                            <span className="text-white/40 text-sm">Aucun rôle</span>
                          ) : (
                            roles.map((r) => {
                              const revocable =
                                isSuperAdmin && REVOCABLES.includes(r) && !enCours;
                              return (
                                <span
                                  key={r}
                                  className={`inline-flex items-center gap-2 px-2 py-1 rounded border text-xs ${ROLE_BADGE[r] || ROLE_BADGE.user}`}
                                >
                                  {ROLE_LABELS[r] || r}
                                  {revocable && (
                                    <button
                                      type="button"
                                      onClick={() => handleRevoke(u.id, r, u.email)}
                                      disabled={busyUserId !== null}
                                      aria-label={`Révoquer le rôle ${ROLE_LABELS[r] || r} à ${u.email || u.id}`}
                                      title={`Révoquer ${ROLE_LABELS[r] || r}`}
                                      className="text-white/60 hover:text-danger transition-colors disabled:opacity-40"
                                    >
                                      ×
                                    </button>
                                  )}
                                  {isSuperAdmin && r === 'super_admin' && (
                                    <span
                                      className="text-white/30"
                                      title="Le rôle super administrateur ne se révoque pas depuis cet onglet"
                                    >
                                      🔒
                                    </span>
                                  )}
                                </span>
                              );
                            })
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {u.is_active ? (
                          <span className="text-success-500 text-sm">Actif</span>
                        ) : (
                          <span className="text-danger text-sm">Suspendu</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-2">
                          {ATTRIBUABLES.filter((r) => !roles.includes(r)).map((r) => (
                            <button
                              key={r}
                              type="button"
                              onClick={() => handleAssign(u.id, r, u.email)}
                              disabled={busyUserId !== null}
                              className="px-3 py-1 rounded border border-white/20 text-white/70 hover:bg-white/5 transition-colors text-xs disabled:opacity-40"
                            >
                              + {ROLE_LABELS[r]}
                            </button>
                          ))}
                          {ATTRIBUABLES.every((r) => roles.includes(r)) && (
                            <span className="text-white/30 text-xs">Tous attribués</span>
                          )}
                          {enCours && <span className="text-white/40 text-xs">…</span>}
                          {autreEnCours && <span className="text-white/20 text-xs">—</span>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <p className="text-white/40 text-xs">
        Les rôles affichés proviennent de la table <code>user_roles</code>, lue par
        le serveur. Toute modification est vérifiée côté serveur, y compris la
        protection du dernier super administrateur.
        {isSuperAdmin
          ? " Vous pouvez révoquer les rôles agent, modérateur et administrateur."
          : " La révocation est réservée aux super administrateurs."}
      </p>
    </div>
  );
}
