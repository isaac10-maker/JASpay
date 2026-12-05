//
// JASpay — Edge Function : jaspay-admin-users
// Remplace les routes Express :
// GET /api/admin/stats
// GET /api/admin/users
// GET /api/admin/users/:id
// POST /api/admin/users/:id/suspend
// POST /api/admin/users/:id/reactivate
// DELETE /api/admin/users/:id
// POST /api/admin/users/:id/roles
// DELETE /api/admin/users/:id/roles/:role
// POST /api/admin/transactions/:id/assign
//
// Gestion utilisateurs et rôles.
// Vérifie : JWT, rôle (super_admin/admin), compte actif,
// session admin (revoked_at, expires_at), protections super_admin.
//


import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
};

// ---------------------------------------------------------------------------
// LOT B — constantes partagees
// ---------------------------------------------------------------------------

// Roles acceptes par la contrainte user_roles_role_check.
const VALID_ROLES = ['super_admin', 'admin', 'agent', 'moderator', 'user'];

// Pagination : valeurs par defaut et bornes dures (aucune confiance au client).
const LIST_DEFAULT_LIMIT = 50;
const LIST_MAX_LIMIT = 200;
const LIST_MAX_OFFSET = 100000;

// Messages d erreur de la revocation, produits ICI et non plus par le SQL.
// La table est indexee par le code renvoye par la fonction PostgreSQL : le
// texte affiche ne depend donc plus du contenu de la base, et il est accentue.
// Guillemets doubles partout : aucune sequence d antislash.
const REVOCATION_ERRORS = {
  INVALID_ROLE: {
    status: 400,
    message: "Rôle inconnu ou non autorisé.",
  },
  INVALID_ARGUMENT: {
    status: 400,
    message: "Cible ou appelant manquant.",
  },
  LAST_SUPER_ADMIN: {
    status: 400,
    message: "Impossible de révoquer le dernier super administrateur de la plateforme.",
  },
  SELF_REVOKE_SUPER_ADMIN: {
    status: 400,
    message: "Un super administrateur ne peut pas révoquer son propre rôle super_admin.",
  },
  ROLE_NOT_FOUND: {
    status: 404,
    message: "L'utilisateur ne possède pas ce rôle.",
  },
  INSUFFICIENT_ROLE: {
    status: 403,
    message: "Vous n'avez pas les droits nécessaires pour révoquer ce rôle.",
  },
  CANNOT_REVOKE_SUPER_ADMIN: {
    status: 403,
    message: "Seul un super administrateur peut modifier les rôles d'un super administrateur.",
  },
  IDENTITY_MISMATCH: {
    status: 403,
    message: "Identité de l'appelant invalide.",
  },
  CALLER_INACTIVE: {
    status: 403,
    message: "Votre compte est suspendu ou inactif.",
  },
  TEMPORARILY_DISABLED: {
    status: 503,
    message: "La révocation de rôle est temporairement désactivée. Aucune modification n'a été effectuée. Contactez le super administrateur.",
  },
};

// Erreur de lecture apres ecriture : utilisee quand une ligne reste
// introuvable alors que l ecriture a ete annoncee comme reussie.
// Meme structure que REVOCATION_ERRORS : un statut et un message, jamais 200.
const ABSENT_ROW_ERROR = {
  status: 500,
  message: "Aucune modification n'est confirmée : la ligne attendue est introuvable.",
};

const REVOCATION_FALLBACK = {
  status: 500,
  message: "Erreur lors de la révocation du rôle.",
};

// Message commun aux deux routes qui protegent les comptes super_admin.
const SUPER_ADMIN_PROTECTED_MESSAGE =
  "Seul un super administrateur peut modifier les rôles ou les sessions d'un super administrateur.";

// Limite haute de pagination : entier positif, borne a LIST_MAX_LIMIT.
function clampLimit(raw) {
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n) || n <= 0) return LIST_DEFAULT_LIMIT;
  return Math.min(n, LIST_MAX_LIMIT);
}

// Decalage : entier positif ou nul, borne a LIST_MAX_OFFSET.
function clampOffset(raw) {
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(n, LIST_MAX_OFFSET);
}

// Reconnait /api/admin/users/<uuid><suffixe> SANS expression reguliere a
// antislash, et valide strictement l identifiant.
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

// ---------------------------------------------------------------------------
// Pourquoi aucun embed user_roles(...) n est utilise ici.
//
// Verifie en production (lecture seule) ET sur un vrai PostgREST 12.2.3 :
// il n existe AUCUNE cle etrangere entre public.profiles et public.user_roles.
// Les deux referencent auth.users, schema non expose par PostgREST :
//
//   profiles.id      -> auth.users(id)
//   user_roles.user_id -> auth.users(id)
//
// Tout embed profiles -> user_roles, avec ou sans hint de cle, est donc
// rejete par PostgREST :
//   PGRST200  Could not find a relationship between profiles and user_roles
//   HTTP 400
//
// Consequence : la version v4 deployee demande cet embed dans la liste des
// utilisateurs et renvoie une erreur 400 en production. Le present lot
// remplace l embed par DEUX requetes, ce qui a en plus l avantage de rendre
// la liste des roles COMPLETE (elle est lue pour toute la page, pas seulement
// pour le role filtre).
//
// Borne du filtre de role : au-dela, on refuse explicitement plutot que de
// renvoyer un resultat partiel silencieux.
//
// Valeur mesuree sur le banc (PostgREST 12.2.3, 2026-12-02) : la requete
// in() sur les identifiants produit une URL dont la longueur croit d environ
// 37 caracteres par identifiant. PostgREST repond 200 a 48 156 caracteres
// (1 300 identifiants) et 400 Bad Request a 50 006 caracteres (1 350), soit
// une limite de fait voisine de 50 000 caracteres. La passerelle de
// production impose en outre ses propres limites. 5000 etait donc inatteignable
// et l erreur aurait ete un 500 opaque issu de PostgREST, pas le refus
// explicite prevu. 200 plafonne l URL a environ 7 520 caracteres, soit une
// marge de plus de six fois sous la limite mesuree, et correspond a la taille
// de page maximale servie par cette function.
const ROLE_FILTER_MAX_USERS = 200;

function matchUserSubroute(path, suffix) {
  const marker = '/api/admin/users/';
  if (!path.startsWith(marker)) return null;
  if (!path.endsWith(suffix)) return null;
  if (path.length <= marker.length + suffix.length) return null;
  const middle = path.slice(marker.length, path.length - suffix.length);
  return UUID_PATTERN.test(middle) ? middle : null;
}

// Extrait /api/... du chemin complet.
function extractApiPath(pathname) {
  let p = pathname.replace(/\/+$/, '');
  const idx = p.indexOf('/api/');
  if (idx >= 0) p = p.slice(idx);
  return p;
}

async function handler(req) {
  // Gérer le preflight CORS
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const url = new URL(req.url);
  const path = extractApiPath(url.pathname);

  // Récupérer le token JWT
  const authHeader = req.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return new Response(
      JSON.stringify({ error: 'Token d\'authentification manquant' }),
      { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  const token = authHeader.substring(7);

  // Client avec clé anon pour vérifier l'utilisateur
  const supabaseClient = createClient(
    Deno.env.get('SUPABASE_URL'),
    Deno.env.get('SUPABASE_ANON_KEY')
  );

  const { data: { user }, error: authError } = await supabaseClient.auth.getUser(token);
  if (authError || !user) {
    return new Response(
      JSON.stringify({ error: 'Token invalide ou expiré' }),
      { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  const userId = user.id;

  // Client avec clé service_role pour les opérations privilégiées
  const supabaseAdmin = createClient(
    Deno.env.get('SUPABASE_URL'),
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),
    { auth: { persistSession: false } }
  );

  // --- Vérification des rôles ---
  const { data: userRoles } = await supabaseAdmin
    .from('user_roles')
    .select('role')
    .eq('user_id', userId);

  const roles = userRoles ? userRoles.map((r) => r.role) : [];
  const isSuperAdmin = roles.includes('super_admin');
  const isAdmin = roles.includes('admin');

  if (!isSuperAdmin && !isAdmin) {
    return new Response(
      JSON.stringify({ error: 'Accès refusé : rôle administrateur requis' }),
      { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  // --- Vérification du compte actif ---
  const { data: profile } = await supabaseAdmin
    .from('profiles')
    .select('is_active')
    .eq('id', userId)
    .maybeSingle();

  if (!profile || !profile.is_active) {
    return new Response(
      JSON.stringify({ error: 'Compte suspendu ou inactif' }),
      { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }

  // --- Vérification de la session admin (revoked_at, expires_at) ---
  const { data: session } = await supabaseAdmin
    .from('admin_sessions')
    .select('id, revoked_at, expires_at, last_activity')
    .eq('admin_user_id', userId)
    // is(), et surtout PAS eq(..., null) : supabase-js traduit eq('col', null)
    // en col=eq.null, que PostgREST envoie a PostgreSQL comme la chaine
    // "null". Sur une colonne timestamptz, cela remonte une erreur 22007
    // (invalid input syntax for type timestamp) et donc un HTTP 400.
    // Consequence : la recherche de session ouverte echouait TOUJOURS, une
    // nouvelle session etait ouverte a chaque appel, et la table
    // admin_sessions grossissait sans limite.
    .is('revoked_at', null)
    // D5 : une session EXPIREE n'est pas une session ouverte. Sans cette
    // borne, la session la plus recente etait retenue meme perimee : son
    // last_activity etait mis a jour et aucune session fraiche n'etait
    // ouverte, l'appelant restant sur une session morte.
    .gt('expires_at', new Date().toISOString())
    .order('last_activity', { ascending: false })
    .limit(1)
    .maybeSingle();

  // --- Session administrative ---
  // Aucune session active : on en ouvre une. L'autorisation repose sur la
  // liste blanche en base (public.admin_whitelist) et sur le role deja
  // verifie ci-dessus : le JWT, le role super_admin/admin et le compte actif
  // ont tous ete controles avant d'arriver ici. Un email en dur dans le code
  // n'intervient jamais.
  // open_admin_session n'est executable que par service_role et refuse tout
  // appelant sans role administrateur (garde-fou cote base).
  let activeSessionId = session ? session.id : null;

  if (!activeSessionId) {
    const { data: opened, error: openError } = await supabaseAdmin.rpc('open_admin_session', {
      p_admin_user_id: userId,
      p_ttl_hours: 24,
      p_ip_address: req.headers.get('x-forwarded-for'),
      p_user_agent: req.headers.get('user-agent'),
    });

    if (openError || !opened) {
      return new Response(
        JSON.stringify({ error: 'Session administrative impossible a ouvrir' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    activeSessionId = Array.isArray(opened) ? opened[0].session_id : opened.session_id;
  }

  // Mise a jour last_activity
  await supabaseAdmin
    .from('admin_sessions')
    .update({ last_activity: new Date().toISOString() })
    .eq('id', activeSessionId);

  // Helper : journaliser une action admin
  async function logAdminAction(actionType, targetUserId, targetEntityType, targetEntityId, details = {}) {
    try {
      await supabaseAdmin.rpc('log_admin_action', {
        p_admin_user_id: userId,
        p_action_type: actionType,
        p_target_user_id: targetUserId,
        p_target_entity_type: targetEntityType,
        p_target_entity_id: targetEntityId,
        p_details: details,
      });
    } catch (err) {
      console.error('[jaspay-admin-users] Erreur journalisation:', err.message);
    }
  }

  try {
    // --- GET /api/admin/stats ---
    if (path === '/api/admin/stats' && req.method === 'GET') {
      // count: 'exact' est INDISPENSABLE : avec le seul head: true,
      // supabase-js ne demande aucun decompte et count vaut null, ce qui
      // affichait 0 partout.
      const { count: totalUsers } = await supabaseAdmin
        .from('profiles')
        .select('*', { count: 'exact', head: true });

      const { count: activeUsers } = await supabaseAdmin
        .from('profiles')
        .select('*', { count: 'exact', head: true })
        .eq('is_active', true);

      const { count: suspendedUsers } = await supabaseAdmin
        .from('profiles')
        .select('*', { count: 'exact', head: true })
        .eq('is_active', false);

      // E5 : nouvelles inscriptions sur 24 h et 7 jours.
      const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const since7d = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

      const { count: newUsers24h } = await supabaseAdmin
        .from('profiles')
        .select('*', { count: 'exact', head: true })
        .gte('created_at', since24h);

      const { count: newUsers7d } = await supabaseAdmin
        .from('profiles')
        .select('*', { count: 'exact', head: true })
        .gte('created_at', since7d);

      const { count: pendingTx } = await supabaseAdmin
        .from('transactions')
        .select('*', { count: 'exact', head: true })
        .eq('status', 'pending');

      const { count: processingTx } = await supabaseAdmin
        .from('transactions')
        .select('*', { count: 'exact', head: true })
        .eq('status', 'processing');

      const { count: completedTx } = await supabaseAdmin
        .from('transactions')
        .select('*', { count: 'exact', head: true })
        .eq('status', 'completed');

      const { count: rejectedTx } = await supabaseAdmin
        .from('transactions')
        .select('*', { count: 'exact', head: true })
        .eq('status', 'rejected');

      const { data: deposits } = await supabaseAdmin
        .from('transactions')
        .select('amount, currency, transaction_type, status')
        .eq('transaction_type', 'deposit');

      const { data: withdrawals } = await supabaseAdmin
        .from('transactions')
        .select('amount, currency, transaction_type, status')
        .eq('transaction_type', 'withdrawal');

      const sumDeposits = (deposits || []).reduce((acc, t) => acc + Number(t.amount), 0);
      const sumWithdrawals = (withdrawals || []).reduce((acc, t) => acc + Number(t.amount), 0);

      // ATTENTION : profiles(email) etait demande en embed de transactions.
      // Aucune cle etrangere transactions -> profiles n existe : PostgREST
      // repond PGRST200 (HTTP 400) et la route stats echouait entierement.
      // On charge donc les transactions sans embed, puis les emails des
      // profils concernes en UNE requete.
      const { data: recentActivityRaw } = await supabaseAdmin
        .from('transactions')
        .select(`
          transaction_reference,
          transaction_type,
          amount,
          currency,
          status,
          created_at,
          user_id
        `)
        .order('created_at', { ascending: false })
        .limit(10);

      const recentRows = recentActivityRaw || [];
      const recentUserIds = [...new Set(recentRows.map((t) => t.user_id).filter(Boolean))];

      let emailByUserId = {};

      if (recentUserIds.length > 0) {
        const { data: recentProfiles } = await supabaseAdmin
          .from('profiles')
          .select('id, email')
          .in('id', recentUserIds);

        emailByUserId = Object.fromEntries(
          (recentProfiles || []).map((p) => [p.id, p.email])
        );
      }

      // COMPATIBILITÉ ASCENDANTE (demandée en revue) :
      // AdminDashboard.jsx lit tx.profiles?.email. La forme historique de la
      // réponse exposait cet embed ; il n'existe pas en base (aucune clé
      // étrangère transactions -> profiles), mais le frontend y compte.
      // On renvoie donc les DEUX formes :
      //   email           -> forme plate, ajoutée au Lot B ;
      //   profiles.email  -> forme imbriquée, attendue par le dashboard.
      // Les deux portent EXACTEMENT la même valeur. Aucune divergence possible.
      const recentActivity = recentRows.map((t) => {
        const resolvedEmail = emailByUserId[t.user_id] || null;

        return {
          transaction_reference: t.transaction_reference,
          transaction_type: t.transaction_type,
          amount: t.amount,
          currency: t.currency,
          status: t.status,
          created_at: t.created_at,
          user_id: t.user_id,
          email: resolvedEmail,
          profiles: { email: resolvedEmail },
        };
      });

      return new Response(
        JSON.stringify({
          stats: {
            totalUsers: totalUsers || 0,
            activeUsers: activeUsers || 0,
            suspendedUsers: suspendedUsers || 0,
            newUsers24h: newUsers24h || 0,
            newUsers7d: newUsers7d || 0,
            totalDeposits: deposits ? deposits.length : 0,
            totalWithdrawals: withdrawals ? withdrawals.length : 0,
            pendingTransactions: pendingTx || 0,
            processingTransactions: processingTx || 0,
            completedTransactions: completedTx || 0,
            rejectedTransactions: rejectedTx || 0,
            volumeDepositsXOF: Math.round(sumDeposits * 100) / 100,
            volumeWithdrawalsXOF: Math.round(sumWithdrawals * 100) / 100,
          },
          recentActivity: recentActivity || [],
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // --- GET /api/admin/users ---
    if (path === '/api/admin/users' && req.method === 'GET') {
      const params = Object.fromEntries(url.searchParams);
      const limit = clampLimit(params.limit);
      const offset = clampOffset(params.offset);
      const search = params.search;
      const roleFilter = params.role;
      const isActiveParam = params.is_active;

      // E4 : le filtre de role est applique EN BASE, AVANT la pagination.
      //
      // Etape 1 : quels utilisateurs portent ce role ? La table user_roles a
      // une contrainte UNIQUE (user_id, role) : une ligne = un utilisateur
      // pour un role donne, donc aucune deduplication n est necessaire.
      let matchingUserIds = null;

      if (roleFilter) {
        if (!VALID_ROLES.includes(roleFilter)) {
          return new Response(
            JSON.stringify({ error: "Rôle inconnu ou non autorisé.", code: 'INVALID_ROLE' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        const {
          data: roleRows,
          error: roleError,
          count: roleCount,
        } = await supabaseAdmin
          .from('user_roles')
          .select('user_id', { count: 'exact' })
          .eq('role', roleFilter)
          .range(0, ROLE_FILTER_MAX_USERS - 1);

        if (roleError) {
          console.error('[jaspay-admin-users] filtre de role:', roleError.message);
          return new Response(
            JSON.stringify({ error: "Impossible d'appliquer le filtre de rôle." }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        if (typeof roleCount === 'number' && roleCount > ROLE_FILTER_MAX_USERS) {
          return new Response(
            JSON.stringify({
              error: "Trop d'utilisateurs portent ce rôle pour être filtré d'un seul coup. Affinez la recherche.",
              code: 'ROLE_FILTER_TOO_LARGE',
            }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        matchingUserIds = (roleRows || []).map((r) => r.user_id);

        // Aucun utilisateur ne porte ce role : la reponse est vide, et il est
        // inutile d interroger profiles (qui renverrait de toute facon 0).
        if (matchingUserIds.length === 0) {
          return new Response(
            JSON.stringify({ users: [], count: 0, limit, offset }),
            { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
      }

      // Etape 2 : pagination et comptage sur profiles, avec le filtre de role
      // deja applique. Aucun embed : voir le commentaire de ROLE_FILTER_MAX_USERS.
      let query = supabaseAdmin
        .from('profiles')
        .select('id, email, phone, is_active, created_at, updated_at', { count: 'exact' })
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);

      if (search) {
        query = query.ilike('email', `%${search}%`);
      }

      if (isActiveParam !== undefined && isActiveParam !== '') {
        query = query.eq('is_active', isActiveParam === 'true');
      }

      if (matchingUserIds !== null) {
        query = query.in('id', matchingUserIds);
      }

      const { data, error, count } = await query;

      // Le total renvoye doit etre le total FILTRE, pas la taille de la page.
      //
      // Mesure sur banc : avec .range(), PostgREST ne calcule pas le decompte
      // et repond `Content-Range: 0-199/*`. supabase-js renvoie alors
      // `count === null`, et le repli ci-dessous valait `pageUsers.length`.
      // Consequence : `count` valait 200 quel que soit le nombre reel de
      // comptes, et une pagination qui compare l'avancement a `count`
      // s'arretait a la premiere page en croyant avoir tout lu. C'est
      // exactement ce que la pagination de AdminUsers doit eviter.
      //
      // On refait donc un comptage explicite, avec les MEMES filtres et sans
      // pagination, uniquement lorsque le pilote n'a pas fourni le total.
      let totalFiltre = count;

      if (typeof totalFiltre !== 'number') {
        let requeteComptage = supabaseAdmin
          .from('profiles')
          .select('id', { count: 'exact', head: true });

        if (search) requeteComptage = requeteComptage.ilike('email', `%${search}%`);
        if (isActiveParam !== undefined && isActiveParam !== '') {
          requeteComptage = requeteComptage.eq('is_active', isActiveParam === 'true');
        }
        if (matchingUserIds !== null) {
          requeteComptage = requeteComptage.in('id', matchingUserIds);
        }

        const comptage = await requeteComptage;

        if (comptage.error) {
          console.error('[jaspay-admin-users] comptage filtre:', comptage.error.message);
        } else if (typeof comptage.count === 'number') {
          totalFiltre = comptage.count;
        }
      }

      // PostgREST repond 416 (PGRST103, Requested range not satisfiable)
      // quand l offset depasse le nombre de lignes. Ce n est PAS une erreur :
      // la page demandee est simplement vide, et le total reste exploitable.
      // Sans ce cas, un offset eleve remontait en 500 alors que clampOffset
      // autorise jusqu a 100000.
      if (error && error.code === 'PGRST103') {
        return new Response(
          JSON.stringify({ users: [], count: 0, limit, offset, range_not_satisfiable: true }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      if (error) throw error;

      const pageUsers = data || [];
      const pageIds = pageUsers.map((u) => u.id);

      // Etape 3 : TOUS les roles des utilisateurs de la page, en une requete.
      // C est ce qui remplace l alias : la liste affichee reste complete meme
      // quand la liste est filtree sur un role.
      let rolesByUserId = {};

      if (pageIds.length > 0) {
        const { data: pageRoles, error: pageRolesError } = await supabaseAdmin
          .from('user_roles')
          .select('user_id, role')
          .in('user_id', pageIds);

        if (pageRolesError) {
          console.error('[jaspay-admin-users] roles de la page:', pageRolesError.message);
          return new Response(
            JSON.stringify({ error: "Impossible de lire les rôles des utilisateurs." }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        rolesByUserId = (pageRoles || []).reduce((acc, row) => {
          if (!acc[row.user_id]) acc[row.user_id] = [];
          acc[row.user_id].push(row.role);
          return acc;
        }, {});
      }

      return new Response(
        JSON.stringify({
          users: pageUsers.map((u) => ({
            id: u.id,
            email: u.email,
            phone: u.phone,
            is_active: u.is_active,
            roles: rolesByUserId[u.id] || [],
            created_at: u.created_at,
            updated_at: u.updated_at,
          })),
          // Total FILTRE renvoye par le serveur, pas la taille de la page.
          count: typeof totalFiltre === 'number' ? totalFiltre : pageUsers.length,
          limit,
          offset,
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // --- GET /api/admin/users/:id ---
    const userDetailMatch = path.match(/^\/api\/admin\/users\/([a-f0-9-]+)$/);
    if (userDetailMatch && req.method === 'GET') {
      const targetUserId = userDetailMatch[1];

      const { data: targetProfile, error: pError } = await supabaseAdmin
        .from('profiles')
        .select('*')
        .eq('id', targetUserId)
        .maybeSingle();

      if (pError || !targetProfile) {
        return new Response(
          JSON.stringify({ error: 'Utilisateur introuvable' }),
          { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const { data: targetRoles } = await supabaseAdmin
        .from('user_roles')
        .select('role')
        .eq('user_id', targetUserId);

      // ATTENTION : l ancienne version demandait profiles(email) en embed de
      // transactions, ce qui n existe pas non plus (aucune cle etrangere
      // transactions -> profiles) et faisait echouer la route entiere en 400.
      // La requete reste donc SANS embed, et le proprietaire est connu :
      // c est la cible de la route.
      const { data: transactions, error: txError } = await supabaseAdmin
        .from('transactions')
        .select(`
          transaction_reference,
          transaction_type,
          amount,
          currency,
          status,
          created_at,
          bookmaker:bookmakers(name)
        `)
        .eq('user_id', targetUserId)
        .order('created_at', { ascending: false })
        .limit(20);

      if (txError) throw txError;

      return new Response(
        JSON.stringify({
          user: {
            id: targetProfile.id,
            email: targetProfile.email,
            phone: targetProfile.phone,
            is_active: targetProfile.is_active,
            roles: (targetRoles || []).map((r) => r.role),
            created_at: targetProfile.created_at,
            updated_at: targetProfile.updated_at,
          },
          transactions: transactions || [],
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // --- POST /api/admin/users/:id/suspend ---
    const suspendMatch = path.match(/^\/api\/admin\/users\/([a-f0-9-]+)\/suspend$/);
    if (suspendMatch && req.method === 'POST') {
      const targetUserId = suspendMatch[1];

      // Empêcher un admin de se suspendre lui-même
      if (targetUserId === userId) {
        return new Response(
          JSON.stringify({ error: 'Vous ne pouvez pas suspendre votre propre compte' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Empêcher un admin ordinaire de suspendre un super_admin
      const { data: suspendTargetRoles } = await supabaseAdmin
        .from('user_roles')
        .select('role')
        .eq('user_id', targetUserId);

      const targetHasSuperAdmin = (suspendTargetRoles || []).some((r) => r.role === 'super_admin');
      if (targetHasSuperAdmin && !isSuperAdmin) {
        return new Response(
          JSON.stringify({ error: 'Seul un super administrateur peut suspendre un super administrateur' }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const { data: updated, error } = await supabaseAdmin
        .from('profiles')
        .update({ is_active: false })
        .eq('id', targetUserId)
        .select()
        .maybeSingle();

      if (error) {
        return new Response(
          JSON.stringify({ error: error.message }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      if (!updated) {
        return new Response(
          JSON.stringify({ error: 'Utilisateur introuvable' }),
          { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      await logAdminAction('suspend_user', targetUserId, 'user', targetUserId, {
        reason: 'Suspension de compte par administrateur',
      });

      return new Response(
        JSON.stringify({
          user: { id: updated.id, email: updated.email, is_active: updated.is_active },
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // --- POST /api/admin/users/:id/reactivate ---
    const reactivateMatch = path.match(/^\/api\/admin\/users\/([a-f0-9-]+)\/reactivate$/);
    if (reactivateMatch && req.method === 'POST') {
      const targetUserId = reactivateMatch[1];

      const { data: updated, error } = await supabaseAdmin
        .from('profiles')
        .update({ is_active: true })
        .eq('id', targetUserId)
        .select()
        .maybeSingle();

      if (error) {
        return new Response(
          JSON.stringify({ error: error.message }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      if (!updated) {
        return new Response(
          JSON.stringify({ error: 'Utilisateur introuvable' }),
          { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      await logAdminAction('reactivate_user', targetUserId, 'user', targetUserId, {
        reason: 'Réactivation de compte par administrateur',
      });

      return new Response(
        JSON.stringify({
          user: { id: updated.id, email: updated.email, is_active: updated.is_active },
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // --- DELETE /api/admin/users/:id/sessions ---
    // E10 : revoque toutes les sessions administratives OUVERTES de la cible.
    // Ouvert a admin et super_admin, mais un admin ne peut pas viser un
    // compte portant super_admin. Journalise, et renvoie le nombre reel.
    //
    // Route reconnue sans expression reguliere a antislash : matchUserSubroute
    // valide strictement l identifiant et le suffixe.
    const revokeSessionsTargetUserId = matchUserSubroute(path, '/sessions');
    if (revokeSessionsTargetUserId && req.method === 'DELETE') {
      // 1. La cible porte-t-elle super_admin ?
      const { data: sessionTargetRoles, error: sessionTargetError } = await supabaseAdmin
        .from('user_roles')
        .select('role')
        .eq('user_id', revokeSessionsTargetUserId);

      if (sessionTargetError) {
        console.error('[jaspay-admin-users] lecture roles cible sessions:', sessionTargetError.message);
        return new Response(
          JSON.stringify({ error: "Impossible de vérifier les rôles de cet utilisateur." }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const sessionTargetHasSuperAdmin = (sessionTargetRoles || []).some(
        (r) => r.role === 'super_admin'
      );

      if (sessionTargetHasSuperAdmin && !isSuperAdmin) {
        return new Response(
          JSON.stringify({ error: SUPER_ADMIN_PROTECTED_MESSAGE, code: 'CANNOT_REVOKE_SUPER_ADMIN' }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // 2. Combien de sessions ouvertes ? On compte AVANT, pour pouvoir
      //    distinguer "aucune session ouverte" de "la mise a jour n a rien
      //    fait".
      // D5 : on ne compte que les sessions REELLEMENT actives : non revoquees
      // ET non expirees. Une session expiree n'a plus d'usage, la compter
      // gonflerait revoked_sessions et donnerait un chiffre trompeur.
      const nowIso = new Date().toISOString();

      const { count: openSessionsBefore, error: openCountError } = await supabaseAdmin
        .from('admin_sessions')
        .select('*', { count: 'exact', head: true })
        .eq('admin_user_id', revokeSessionsTargetUserId)
        .is('revoked_at', null)
        .gt('expires_at', nowIso);

      if (openCountError) {
        console.error('[jaspay-admin-users] comptage sessions:', openCountError.message);
        return new Response(
          JSON.stringify({ error: "Impossible de compter les sessions de cet utilisateur." }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      let revokedCount = 0;

      if (openSessionsBefore > 0) {
        const revokedAt = new Date().toISOString();

        const { data: revokedRows, error: revokeSessionsError } = await supabaseAdmin
          .from('admin_sessions')
          .update({ revoked_at: revokedAt })
          .eq('admin_user_id', revokeSessionsTargetUserId)
          .is('revoked_at', null)
          .select('id');

        if (revokeSessionsError) {
          console.error('[jaspay-admin-users] revocation sessions:', revokeSessionsError.message);
          return new Response(
            JSON.stringify({ error: "Erreur lors de la révocation des sessions." }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        revokedCount = (revokedRows || []).length;

        // 3. Verification : plus aucune session ouverte ne doit subsister.
        //    Meme logique que pour les roles : on ne se contente pas de
        //    croire l ecriture, on relit.
        const { count: openSessionsAfter, error: afterCountError } = await supabaseAdmin
          .from('admin_sessions')
          .select('*', { count: 'exact', head: true })
          .eq('admin_user_id', revokeSessionsTargetUserId)
          .is('revoked_at', null)
          .gt('expires_at', nowIso);

        if (afterCountError) {
          console.error('[jaspay-admin-users] verification sessions:', afterCountError.message);
          return new Response(
            JSON.stringify({
              error: "Révocation non vérifiable : aucune modification n'est confirmée.",
              code: 'SESSIONS_UNVERIFIED',
            }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        if (openSessionsAfter > 0) {
          console.error(
            '[jaspay-admin-users] FAUX SUCCÈS DÉTECTÉ : ' + openSessionsAfter +
            ' session(s) encore ouverte(s) pour ' + revokeSessionsTargetUserId + '.'
          );
          return new Response(
            JSON.stringify({
              error: "La révocation des sessions n'a pas pris effet. Aucune modification n'est confirmée.",
              code: 'SESSIONS_NOT_EFFECTIVE',
            }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
      }

      // 4. Journalisation — une seule ligne, et seulement si l ecriture a eu
      //    lieu (aucune trace pour une demande sans effet).
      if (revokedCount > 0) {
        await logAdminAction('revoke_sessions', revokeSessionsTargetUserId, 'profile', revokeSessionsTargetUserId, {
          action: 'revoke_admin_sessions',
          revoked_sessions: revokedCount,
          revoked_by: userId,
          target_was_super_admin: sessionTargetHasSuperAdmin,
        });
      }

      return new Response(
        JSON.stringify({
          success: true,
          user_id: revokeSessionsTargetUserId,
          revoked_sessions: revokedCount,
          open_sessions_before: openSessionsBefore,
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // --- DELETE /api/admin/users/:id ---
    const deleteMatch = path.match(/^\/api\/admin\/users\/([a-f0-9-]+)$/);
    if (deleteMatch && req.method === 'DELETE') {
      const targetUserId = deleteMatch[1];

      // Empêcher le super_admin de se supprimer lui-même
      if (targetUserId === userId) {
        return new Response(
          JSON.stringify({ error: 'Vous ne pouvez pas supprimer votre propre compte' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // ---------------------------------------------------------------------
      // D1 — protection du dernier super administrateur (cote Edge).
      //
      // La base porte desormais la meme regle (migration 010, trigger differe
      // trg_assert_super_admin_present). Ce controle-ci ne la remplace pas :
      // il la precede pour renvoyer un 400 explicite au lieu d'une erreur SQL
      // remontee en 500. Le filet reste la base, qui couvre aussi les chemins
      // que l'Edge ne voit pas (suppression directe, cascade, autre fonction).
      // ---------------------------------------------------------------------
      const { count: superAdminCount, error: countError } = await supabaseAdmin
        .from('user_roles')
        .select('*', { count: 'exact', head: true })
        .eq('role', 'super_admin');

      if (countError) {
        console.error('[jaspay-admin-users] comptage super_admin:', countError.message);
        return new Response(
          JSON.stringify({ error: "Impossible de vérifier les super administrateurs." }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const { data: delTargetRoles, error: delRolesError } = await supabaseAdmin
        .from('user_roles')
        .select('role')
        .eq('user_id', targetUserId);

      if (delRolesError) {
        console.error('[jaspay-admin-users] lecture roles cible:', delRolesError.message);
        return new Response(
          JSON.stringify({ error: "Impossible de vérifier les rôles de cet utilisateur." }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const targetIsSuperAdmin = (delTargetRoles || []).some((r) => r.role === 'super_admin');

      if (targetIsSuperAdmin && (superAdminCount || 0) <= 1) {
        return new Response(
          JSON.stringify({
            error: "Impossible de supprimer le dernier super administrateur : nommez d'abord un autre super administrateur.",
            code: 'LAST_SUPER_ADMIN',
          }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const { error } = await supabaseAdmin
        .from('profiles')
        .delete()
        .eq('id', targetUserId);

      if (error) {
        // Repli : si la base refuse pour cause de dernier super_admin (trigger
        // de la migration 010, ERRCODE 23514), on renvoie un 400 explicite et
        // non un 500 technique.
        const rawMessage = error.message || '';
        if (rawMessage.includes('LAST_SUPER_ADMIN')) {
          return new Response(
            JSON.stringify({
              error: "Impossible de supprimer le dernier super administrateur.",
              code: 'LAST_SUPER_ADMIN',
            }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }
        return new Response(
          JSON.stringify({ error: error.message }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      await logAdminAction('delete_user', targetUserId, 'user', targetUserId, {
        reason: 'Suppression de compte par super administrateur',
      });

      return new Response(
        JSON.stringify({ success: true }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // --- POST /api/admin/users/:id/roles ---
    const assignRoleMatch = path.match(/^\/api\/admin\/users\/([a-f0-9-]+)\/roles$/);
    if (assignRoleMatch && req.method === 'POST') {
      const targetUserId = assignRoleMatch[1];
      const body = await req.json();
      const { role } = body;

      // E9b — attribution de role.
      // Regles :
      //   * seuls les super_admin attribuent admin et super_admin ;
      //   * un admin n attribue que agent, moderator et user ;
      //   * personne n attribue de role a un compte portant super_admin,
      //     sauf un super_admin ;
      //   * les roles de la cible sont lus AVANT toute ecriture, et la
      //     decision se prend sur cette lecture.
      if (!role || !VALID_ROLES.includes(role)) {
        return new Response(
          JSON.stringify({ error: "Rôle inconnu ou non autorisé.", code: 'INVALID_ROLE' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // 1. Lecture des roles de la cible, AVANT attribution.
      const { data: assignTargetRoles, error: assignTargetError } = await supabaseAdmin
        .from('user_roles')
        .select('role')
        .eq('user_id', targetUserId);

      if (assignTargetError) {
        console.error('[jaspay-admin-users] lecture roles cible:', assignTargetError.message);
        return new Response(
          JSON.stringify({ error: "Impossible de vérifier les rôles de cet utilisateur." }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const assignTargetRoleNames = (assignTargetRoles || []).map((r) => r.role);
      const targetHasSuperAdmin = assignTargetRoleNames.includes('super_admin');

      // 2. Un admin ordinaire ne touche pas a un compte super_admin.
      if (targetHasSuperAdmin && !isSuperAdmin) {
        return new Response(
          JSON.stringify({ error: SUPER_ADMIN_PROTECTED_MESSAGE, code: 'CANNOT_ASSIGN_ON_SUPER_ADMIN' }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // 3. admin et super_admin : super_admin uniquement.
      if ((role === 'admin' || role === 'super_admin') && !isSuperAdmin) {
        return new Response(
          JSON.stringify({
            error: "Seul un super administrateur peut attribuer le rôle " + role + ".",
            code: 'INSUFFICIENT_ROLE',
          }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // 4. Role deja porte : on le dit clairement plutot que de laisser
      //    remonter une violation de contrainte.
      if (assignTargetRoleNames.includes(role)) {
        return new Response(
          JSON.stringify({
            error: "Cet utilisateur possède déjà le rôle " + role + ".",
            code: 'ROLE_ALREADY_ASSIGNED',
          }),
          { status: 409, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const { data, error } = await supabaseAdmin
        .from('user_roles')
        .insert({
          user_id: targetUserId,
          role,
          assigned_by: userId,
          assigned_at: new Date().toISOString(),
        })
        .select()
        .maybeSingle();

      if (error) {
        return new Response(
          JSON.stringify({ error: error.message }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      if (!data) {
        return new Response(
          JSON.stringify({ error: 'Attribution du role non confirmee' }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      await logAdminAction('assign_role', targetUserId, 'user_roles', data.id, {
        role,
        assigned_by: userId,
        roles_before: assignTargetRoleNames,
        target_was_super_admin: targetHasSuperAdmin,
      });

      return new Response(
        JSON.stringify({ role: data.role, user_id: data.user_id }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // --- DELETE /api/admin/users/:id/roles/:role ---
    const revokeRoleMatch = path.match(/^\/api\/admin\/users\/([a-f0-9-]+)\/roles\/([a-z_]+)$/);
    if (revokeRoleMatch && req.method === 'DELETE') {
      const targetUserId = revokeRoleMatch[1];
      const role = revokeRoleMatch[2];

      const validRoles = ['super_admin', 'admin', 'agent', 'moderator', 'user'];
      if (!validRoles.includes(role)) {
        return new Response(
          JSON.stringify({ error: 'Rôle invalide', code: 'INVALID_ROLE' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // La révocation est TOUTE entière décidée par la fonction PostgreSQL :
      // révocation réelle du rôle, protections super_admin, verrouillage
      // anti-concurrence, révocation des sessions et journalisation. L'Edge
      // Function ne décide de rien et ne journalise pas : elle transmet, puis
      // traduit le code d'erreur en statut HTTP.
      //
      // p_revoked_by = userId issu du JWT vérifié ci-dessus (jamais un champ du
      // corps de requête). p_role est validé par la liste blanche ci-dessus et
      // revalidé par la fonction SQL.
      // -----------------------------------------------------------------------
      // SCEAU TEMPOREL (correction D3/D4)
      //
      // Avant l'operation, on releve la date de la derniere trace d'audit de
      // cet appelant pour cette action. Apres l'operation, la preuve devra
      // porter une date STRICTEMENT posterieure a ce sceau, ET concerner le
      // meme role ET la meme cible.
      //
      // Sans cela, une ligne d'audit ancienne — d'un autre role, ou meme d'une
      // autre operation sur la meme cible — validait n'importe quelle nouvelle
      // revocation. Constat en revue : une ligne du 29 novembre concernant le
      // role agent validait une operation sur moderator le 2 decembre.
      //
      // Si la lecture du sceau echoue, on n'invente pas de valeur : on passe
      // un sceau infini, ce qui force la preuve a echouer et donc un HTTP 500.
      // Le doute se tranche du cote sur, jamais du cote « succes ».
      // -----------------------------------------------------------------------
      let sealIso = '9999-12-31T00:00:00.000Z';

      const { data: sealRow, error: sealError } = await supabaseAdmin
        .from('admin_actions')
        .select('created_at')
        .eq('admin_user_id', userId)
        .eq('action_type', 'revoke_role')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (sealError) {
        console.error('[jaspay-admin-users] sceau d audit illisible:', sealError.message);
      } else {
        // Aucune trace anterieure : tout ce qui est ecrit apres est recevable.
        sealIso = sealRow ? sealRow.created_at : '1970-01-01T00:00:00.000Z';
      }

      const { data, error } = await supabaseAdmin.rpc('revoke_user_role_atomic', {
        p_target_user_id: targetUserId,
        p_role: role,
        p_revoked_by: userId,
      });

      if (error) {
        console.error('[jaspay-admin-users] revoke_user_role_atomic:', error.message);
        return new Response(
          JSON.stringify({ error: 'Erreur lors de la révocation du rôle' }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // supabase-js renvoie un tableau pour une fonction RETURNS TABLE : on
      // accepte les deux formes, et l'absence de ligne est traitée comme un
      // échec — jamais comme un succès.
      const result = Array.isArray(data) ? data[0] : data;

      if (!result || result.success !== true) {
        const code = result?.error_code || 'UNKNOWN_ERROR';

        // Statut HTTP ET message viennent de REVOCATION_ERRORS : le texte
        // affiche est accentue et fixe, il ne depend plus du contenu de la
        // base. Un code inconnu tombe sur 500 et un message generique —
        // jamais sur un 200.
        const mapped = REVOCATION_ERRORS[code] || REVOCATION_FALLBACK;

        return new Response(
          JSON.stringify({ error: mapped.message, code }),
          { status: mapped.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // -----------------------------------------------------------------------
      // Défense en profondeur contre le faux succès.
      //
      // Le SQL dit success = true. Ce n'est pas une preuve suffisante : si la
      // base portait encore l'ancienne fonction no-op, elle renverrait
      // exactement la même chose sans avoir rien supprimé. On RELIT donc
      // user_roles pour vérifier que la ligne a réellement disparu.
      //
      // Coût : une requête indexée sur (user_id, role), après une écriture.
      // Bénéfice : l'interface ne peut plus jamais annoncer une révocation
      // qui n'a pas eu lieu.
      // -----------------------------------------------------------------------
      const { data: stillThere, error: verifyError } = await supabaseAdmin
        .from('user_roles')
        .select('id')
        .eq('user_id', targetUserId)
        .eq('role', role)
        .maybeSingle();

      if (verifyError) {
        console.error(
          '[jaspay-admin-users] vérification post-révocation impossible:',
          verifyError.message
        );
        return new Response(
          JSON.stringify({
            error: "Révocation non vérifiable : aucune modification n'est confirmée.",
            code: 'REVOCATION_UNVERIFIED',
          }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // La ligne doit avoir DISPARU. Si elle est encore la, c est un faux
      // succes (ancienne fonction no-op en base) : 500, jamais 200.
      if (stillThere) {
        console.error(
          '[jaspay-admin-users] FAUX SUCCÈS DÉTECTÉ : le rôle ' +
            role + ' est toujours présent pour ' + targetUserId +
            ' alors que la fonction SQL a renvoyé success = true.'
        );
        return new Response(
          JSON.stringify({
            error: "La révocation n'a pas pris effet. Aucune modification n'est confirmée.",
            code: 'REVOCATION_NOT_EFFECTIVE',
          }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Troisieme cas : le SQL a annonce un succes, la ligne est bien absente,
      // mais on ne peut pas prouver qu ELLE a ete supprimee (elle pouvait deja
      // manquer). Le SQL journalise dans la meme transaction : on exige donc
      // une trace d audit LIIEE a cette operation precise.
      //
      // La preuve doit satisfaire QUATRE conditions :
      //   1. meme appelant (admin_user_id) ;
      //   2. meme type d action (revoke_role) ;
      //   3. MEME CIBLE et MEME ROLE que l operation courante ;
      //   4. date STRICTEMENT posterieure au sceau releve avant l operation.
      //
      // Les conditions 3 et 4 sont la correction D3/D4. La 3 empeche qu'une
      // revocation d'un autre role valide l'operation ; la 4 empeche qu'une
      // trace ancienne la valide.
      const { data: auditRow, error: auditReadError } = await supabaseAdmin
        .from('admin_actions')
        .select('id, created_at, target_user_id, details')
        .eq('admin_user_id', userId)
        .eq('action_type', 'revoke_role')
        .eq('target_user_id', targetUserId)
        .eq('details->>role', role)
        .gt('created_at', sealIso)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      // Double controle cote client : on ne se contente pas de faire confiance
      // au filtre, on verifie la ligne recue.
      const proofIsBound =
        auditRow &&
        auditRow.target_user_id === targetUserId &&
        auditRow.details &&
        auditRow.details.role === role &&
        typeof auditRow.created_at === 'string' &&
        auditRow.created_at > sealIso;

      if (auditReadError || !proofIsBound) {
        console.error(
          '[jaspay-admin-users] SUCCÈS NON PROUVÉ : aucune trace d audit liée à cette opération ' +
            '(rôle ' + role + ', cible ' + targetUserId + ', postérieure au sceau ' + sealIso + '). ' +
            'Détail: ' + (auditReadError ? auditReadError.message : 'aucune ligne correspondante')
        );
        return new Response(
          JSON.stringify({
            error: ABSENT_ROW_ERROR.message,
            code: 'REVOCATION_NOT_EFFECTIVE',
          }),
          { status: ABSENT_ROW_ERROR.status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Journalisation : faite par la fonction SQL, dans la même transaction.
      // Ne PAS appeler logAdminAction() ici, cela créerait une seconde ligne
      // d'audit pour une seule action.

      return new Response(
        JSON.stringify({
          success: true,
          role,
          user_id: targetUserId,
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // --- POST /api/admin/transactions/:id/assign ---
    const assignMatch = path.match(/^\/api\/admin\/transactions\/([a-f0-9-]+)\/assign$/);
    if (assignMatch && req.method === 'POST') {
      const transactionId = assignMatch[1];
      const body = await req.json();
      const { agent_id } = body;

      if (!agent_id) {
        return new Response(
          JSON.stringify({ error: 'ID de l\'agent requis' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      // Vérifier que l'agent existe et a le rôle agent
      const { data: agentRoles } = await supabaseAdmin
        .from('user_roles')
        .select('role')
        .eq('user_id', agent_id);

      const isAgent = (agentRoles || []).some((r) => r.role === 'agent');
      if (!isAgent) {
        return new Response(
          JSON.stringify({ error: 'L\'utilisateur cible n\'est pas un agent' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const { data: updated, error } = await supabaseAdmin
        .from('transactions')
        .update({ assigned_agent_id: agent_id })
        .eq('id', transactionId)
        .select()
        .maybeSingle();

      if (error) {
        return new Response(
          JSON.stringify({ error: error.message }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      if (!updated) {
        return new Response(
          JSON.stringify({ error: 'Transaction introuvable' }),
          { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      await logAdminAction(
        'assign_transaction_agent',
        agent_id,
        'transaction',
        updated.id,
        { agent_id }
      );

      return new Response(
        JSON.stringify({ transaction: updated }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({ error: 'Route non trouvée' }),
      { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    console.error('[jaspay-admin-users] Erreur:', err && err.message ? err.message : err);
    return new Response(
      JSON.stringify({ error: 'Erreur serveur' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
}

// Supabase Edge Runtime exige un appel explicite a Deno.serve.
Deno.serve(handler);
