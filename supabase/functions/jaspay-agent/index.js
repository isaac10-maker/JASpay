//
// JASpay — Edge Function : jaspay-agent
// Remplace les routes Express :
// GET /api/agent/transactions
// POST /api/agent/transactions/:id/process
//
// Operations agent sur transactions attribuees.
// Verifie : JWT, role (agent/admin/super_admin), compte actif,
// session admin (revoked_at, expires_at), assignation de l'agent.
//
// AUCUN IMPORT CDN : l'import du SDK via esm.sh casse le demarrage
// (BOOT_ERROR / 503). On utilise fetch + PostgREST directement.
// Deno.serve(handler) est obligatoire en fin de fichier.

import { masquerChamps, redigerMessage } from '../_shared/redaction.js';

const ALLOWED_ORIGINS = [
  'https://jaspay.vercel.app',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
];

// CORS restreint : l'origine n'est renvoyee que si elle est connue.
function buildCorsHeaders(origin) {
  const h = {
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    h['Access-Control-Allow-Origin'] = origin;
  }
  return h;
}

function jsonResponse(body, status, cors) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });
}

// Extrait /api/... du chemin complet.
// Sans cela, path vaut /functions/v1/jaspay-agent/api/... et AUCUNE route
// ne correspond.
function extractApiPath(pathname) {
  let p = pathname.replace(/\/+$/, '');
  const idx = p.indexOf('/api/');
  if (idx >= 0) p = p.slice(idx);
  return p;
}

// --- En-tetes PostgREST avec service_role (usage strictement interne) ---
function serviceHeaders(extra) {
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  return {
    apikey: key,
    Authorization: 'Bearer ' + key,
    'Content-Type': 'application/json',
    ...(extra || {}),
  };
}

function restBase() {
  return Deno.env.get('SUPABASE_URL') + '/rest/v1/';
}

// GET PostgREST renvoyant un tableau (jamais d'erreur si 0 ligne).
async function restGet(pathWithQuery) {
  const res = await fetch(restBase() + pathWithQuery, { headers: serviceHeaders() });
  if (!res.ok) {
    const text = await res.text();
    throw new Error('PostgREST GET ' + res.status + ' : ' + text);
  }
  const rows = await res.json();
  return Array.isArray(rows) ? rows : [];
}

// GET PostgREST renvoyant la premiere ligne ou null (sans 406).
async function restGetOne(pathWithQuery) {
  const rows = await restGet(pathWithQuery + '&limit=1');
  return rows.length > 0 ? rows[0] : null;
}

// PATCH PostgREST.
async function restPatch(table, filter, payload) {
  const res = await fetch(restBase() + table + '?' + filter, {
    method: 'PATCH',
    headers: serviceHeaders({ Prefer: 'return=minimal' }),
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error('PostgREST PATCH ' + res.status + ' : ' + text);
  }
  return null;
}

// Etat reel d'une transaction, lu en base. Sert a ne JAMAIS annoncer un statut
// que la base ne confirme pas.
async function etatReel(transactionId) {
  try {
    const rows = await restGet(
      'transactions?select=id,status,transaction_reference&id=eq.' +
        encodeURIComponent(transactionId)
    );
    const t = Array.isArray(rows) ? rows[0] : null;
    return t ? { id: t.id, status: t.status, transaction_reference: t.transaction_reference } : null;
  } catch {
    return null;
  }
}

// RPC PostgREST.
async function restRpc(name, args) {
  const res = await fetch(restBase() + 'rpc/' + name, {
    method: 'POST',
    headers: serviceHeaders(),
    body: JSON.stringify(args),
  });
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  if (!res.ok) {
    throw new Error('PostgREST RPC ' + res.status + ' : ' + text);
  }
  return data;
}

// Verifie le JWT aupres du service Auth (aucun SDK).
async function getUserIdFromToken(token) {
  if (!token) return null;
  try {
    const res = await fetch(Deno.env.get('SUPABASE_URL') + '/auth/v1/user', {
      headers: {
        apikey: Deno.env.get('SUPABASE_ANON_KEY'),
        Authorization: 'Bearer ' + token,
      },
    });
    if (!res.ok) return null;
    const user = await res.json();
    return user && user.id ? user.id : null;
  } catch {
    return null;
  }
}

// Signe une URL temporaire vers un objet du bucket prive payment-proofs.
//
// Le bucket reste prive : c'est l'URL qui porte la signature et la date
// d'expiration, pas le bucket. Duree transmise en secondes (60 par defaut).
// Renvoie l'URL signee, ou null en cas d'echec.
async function signerPreuve(chemin, dureeSecondes) {
  const base = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  try {
    const res = await fetch(base + '/storage/v1/object/sign/payment-proofs/' + chemin, {
      method: 'POST',
      headers: {
        apikey: key,
        Authorization: 'Bearer ' + key,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ expiresIn: dureeSecondes }),
    });

    if (!res.ok) {
      const text = await res.text();
      console.error('[jaspay-agent] Signature de preuve refusee :', res.status, text);
      return null;
    }

    const json = await res.json();

    // Le service renvoie un chemin relatif (/object/sign/...) : on le prefixe
    // avec l'origine Storage pour que le frontend puisse l'ouvrir tel quel.
    if (!json || !json.signedURL) return null;
    return base + '/storage/v1' + json.signedURL;
  } catch (err) {
    console.error(
      '[jaspay-agent] Signature de preuve impossible :',
      err && err.message ? err.message : err
    );
    return null;
  }
}

// Emails des utilisateurs via l'API Admin.
// PostgREST ne peut PAS resoudre l'embed user:auth.users(email) : il n'a pas
// acces au schema auth. C'etait la 2e cause de panne de cette fonction.
async function fetchAuthUserEmails() {
  const base = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const map = {};
  try {
    for (let page = 1; page <= 10; page++) {
      const res = await fetch(base + '/auth/v1/admin/users?page=' + page + '&per_page=1000', {
        headers: { apikey: key, Authorization: 'Bearer ' + key },
      });
      if (!res.ok) break;
      const json = await res.json();
      const users = json.users || [];
      for (const u of users) if (u.id) map[u.id] = u.email;
      if (users.length < 1000) break;
    }
  } catch (e) {
    console.error('[jaspay-agent] Emails indisponibles :', e && e.message ? e.message : e);
  }
  return map;
}

async function handler(req) {
  const cors = buildCorsHeaders(req.headers.get('origin'));

  // Preflight CORS avant toute logique metier.
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cors });
  }

  const url = new URL(req.url);
  const path = extractApiPath(url.pathname);

  // --- Authentification : JWT obligatoire ---
  const authHeader = req.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return jsonResponse({ error: "Token d'authentification manquant" }, 401, cors);
  }

  const token = authHeader.substring(7);
  const userId = await getUserIdFromToken(token);

  if (!userId) {
    return jsonResponse({ error: 'Token invalide ou expiré' }, 401, cors);
  }

  try {
    // --- Verification des roles ---
    const roleRows = await restGet(
      'user_roles?select=role&user_id=eq.' + encodeURIComponent(userId)
    );
    const roles = roleRows.map((r) => r.role);
    const isAdminOrSuper = roles.includes('super_admin') || roles.includes('admin');
    const isAgent = roles.includes('agent');

    if (!isAdminOrSuper && !isAgent) {
      return jsonResponse({ error: 'Accès refusé : rôle insuffisant' }, 403, cors);
    }

    // --- Verification du compte actif ---
    const profile = await restGetOne(
      'profiles?select=is_active&id=eq.' + encodeURIComponent(userId)
    );

    if (!profile || !profile.is_active) {
      return jsonResponse({ error: 'Compte suspendu ou inactif' }, 403, cors);
    }

    // --- Verification de la session admin (revoked_at, expires_at) ---
    const session = await restGetOne(
      'admin_sessions?select=id,revoked_at,expires_at,last_activity' +
        '&admin_user_id=eq.' +
        encodeURIComponent(userId) +
        '&revoked_at=is.null' +
        '&expires_at=gt.' +
        encodeURIComponent(new Date().toISOString()) +
        '&order=last_activity.desc'
    );

    // Aucune session active : on en ouvre une.
    // JWT, role (super_admin/admin/agent) et compte actif ont deja ete
    // verifies. L'autorisation vient de la liste blanche en base
    // (public.admin_whitelist) : aucun email en dur dans ce fichier.
    // open_admin_session n'est executable que par service_role et refuse
    // tout appelant sans role administrateur.
    let activeSessionId = session ? session.id : null;

    if (!activeSessionId) {
      const opened = await restRpc('open_admin_session', {
        p_admin_user_id: userId,
        p_ttl_hours: 24,
        p_ip_address: req.headers.get('x-forwarded-for'),
        p_user_agent: req.headers.get('user-agent'),
      });

      const row = Array.isArray(opened) ? opened[0] : opened;

      if (!row || !row.session_id) {
        return jsonResponse({ error: 'Session administrative impossible a ouvrir' }, 403, cors);
      }

      activeSessionId = row.session_id;
    }

    // Mise a jour last_activity (non bloquante)
    try {
      await restPatch(
        'admin_sessions',
        'id=eq.' + encodeURIComponent(activeSessionId),
        { last_activity: new Date().toISOString() }
      );
    } catch (e) {
      console.error('[jaspay-agent] last_activity non mis a jour :', e && e.message ? e.message : e);
    }

    // --- GET /api/agent/transactions ---
    if (path === '/api/agent/transactions' && req.method === 'GET') {
      const status = url.searchParams.get('status');
      const limitParam = url.searchParams.get('limit');
      const offsetParam = url.searchParams.get('offset');

      const limit = parseInt(limitParam || '50', 10);
      const offset = parseInt(offsetParam || '0', 10);

      const select =
        '*,bookmaker:bookmakers(name),provider:payment_providers(name),' +
        'events:transaction_events(old_status,new_status,changed_at,notes)';

      let query =
        'transactions?select=' +
        encodeURIComponent(select) +
        '&order=created_at.desc' +
        '&limit=' +
        limit +
        '&offset=' +
        offset;

      // Un agent ne voit que ses transactions assignees (sauf admin/super_admin)
      if (!isAdminOrSuper) {
        query += '&assigned_agent_id=eq.' + encodeURIComponent(userId);
      }

      if (status) query += '&status=eq.' + encodeURIComponent(status);

      const rows = await restGet(query);

      // Les emails sont resolus via l'API Admin (PostgREST ne voit pas auth.users).
      let emails = {};
      if (rows.length > 0) emails = await fetchAuthUserEmails();

      // `select=*` remonte toutes les colonnes, dont bookmaker_otp_code.
      // L'agent n'a pas besoin de LIRE l'OTP depuis une liste : il le saisit
      // chez le bookmaker. On masque donc la valeur avant de repondre, en
      // conservant la cle pour que l'interface puisse signaler sa presence.
      const transactions = rows.map((r) => ({
        ...masquerChamps(r),
        user: { email: emails[r.user_id] || null },
      }));

      return jsonResponse({ transactions, count: transactions.length }, 200, cors);
    }

    // --- GET /api/agent/transactions/:id/proof ---
    //
    // Renvoie une URL signee de courte duree vers la capture du recu de depot.
    //
    // Pourquoi un endpoint dedie et pas un bucket public : la preuve contient
    // un montant, une heure et parfois un numero. Elle ne doit etre lisible
    // que par les personnes qui traitent la transaction.
    //
    // Regles d'acces appliquees ici, en plus de celles deja verifiees pour
    // toutes les routes de cette fonction (JWT valide, role agent/admin/super
    // admin, compte actif, session administrative ouverte) :
    //   - la transaction doit exister ;
    //   - un agent simple n'y accede que si la transaction lui est affectee ;
    //   - un admin / super_admin y accede sans restriction d'affectation ;
    //   - le chemin stocke doit commencer par l'identifiant du proprietaire
    //     de la transaction, pour qu'aucun chemin forge ne donne acces au
    //     dossier d'un autre utilisateur.
    const proofMatch = path.match(/^\/api\/agent\/transactions\/([a-f0-9-]+)\/proof$/);
    if (proofMatch && req.method === 'GET') {
      const transactionId = proofMatch[1];

      const tx = await restGetOne(
        'transactions?select=id,user_id,assigned_agent_id,payment_proof_path,transaction_type,status' +
          '&id=eq.' +
          encodeURIComponent(transactionId)
      );

      if (!tx) {
        return jsonResponse({ error: 'Transaction introuvable' }, 404, cors);
      }

      // Un agent simple n'accede qu'aux transactions qui lui sont affectees.
      // Un admin ou super_admin n'a pas cette restriction.
      if (!isAdminOrSuper && tx.assigned_agent_id !== userId) {
        return jsonResponse(
          { error: 'Cette transaction ne vous est pas affectée.' },
          403,
          cors
        );
      }

      if (!tx.payment_proof_path) {
        return jsonResponse(
          { error: "Aucune preuve n'est jointe à cette transaction." },
          404,
          cors
        );
      }

      // Le chemin doit rester dans le dossier du proprietaire de la
      // transaction. Un chemin forge vers un autre dossier est refuse.
      const prefixeAttendu = tx.user_id + '/';
      if (!tx.payment_proof_path.startsWith(prefixeAttendu)) {
        console.error(
          '[jaspay-agent] Chemin de preuve incoherent pour la transaction',
          transactionId
        );
        return jsonResponse(
          { error: 'Chemin de preuve invalide pour cette transaction.' },
          403,
          cors
        );
      }

      // URL signee de 60 secondes. Jamais d'URL permanente, jamais de bucket
      // public : l'objet reste prive et l'URL expire.
      const signed = await signerPreuve(tx.payment_proof_path, 60);

      if (!signed) {
        return jsonResponse(
          { error: 'Impossible de générer un accès à la preuve.' },
          500,
          cors
        );
      }

      return jsonResponse(
        {
          url: signed,
          expires_in: 60,
          transaction_id: tx.id,
          transaction_type: tx.transaction_type,
          status: tx.status,
        },
        200,
        cors
      );
    }

    // --- POST /api/agent/transactions/:id/process ---
    const processMatch = path.match(/^\/api\/agent\/transactions\/([a-f0-9-]+)\/process$/);
    if (processMatch && req.method === 'POST') {
      const transactionId = processMatch[1];

      let body;
      try {
        body = await req.json();
      } catch {
        return jsonResponse({ error: 'Corps JSON invalide' }, 400, cors);
      }

      const { new_status, notes } = body || {};

      if (!['processing', 'completed', 'rejected', 'cancelled'].includes(new_status)) {
        return jsonResponse({ error: 'Statut invalide' }, 400, cors);
      }

      // -----------------------------------------------------------------------
      // CAUSE DU « TRAITEMENT REFUSE »
      // -----------------------------------------------------------------------
      // `process_transaction_atomic` retourne `RETURNS TABLE(...)`. PostgREST
      // renvoie donc un TABLEAU d'objets, pas un objet :
      //
      //   [ { success: false, error_code: 'NOT_ASSIGNED', ... },
      //     { success: true,  error_code: null,          ... } ]
      //
      // Le code faisait `data.success`, toujours `undefined` sur un tableau.
      // La condition `!data.success` etait donc TOUJOURS vraie : chaque clic,
      // y compris par un super administrateur, tombait dans la branche
      // d'erreur, et le repli `data?.error_message || 'Revocation refusee'`
      // affichait « Révocation refusée » — un texte inerte, sans rapport avec
      // l'action demandee.
      //
      // Le defaut est donc double et c'est le premier qui compte :
      //   a) lecture du resultat sur la mauvaise forme (tableau vs objet) ;
      //   b) message de repli trompeur qui masquait (a).
      //
      // Statut de la RPC de production : elle n'a PAS de garde d'assignation.
      // La ligne `NOT_ASSIGNED` observee sur le banc ne vient que du banc, qui
      // a recu une version durcie. Le code ci-dessous doit donc fonctionner
      // avec les DEUX formes de RPC : c'est la seule facon d'etre correct sans
      // supposer que le banc et la production sont identiques.
      let data;
      try {
        data = await restRpc('process_transaction_atomic', {
          p_transaction_id: transactionId,
          p_new_status: new_status,
          p_agent_id: userId,
          p_notes: notes || null,
        });
      } catch (e) {
        console.error('[jaspay-agent] RPC :', e && e.message ? e.message : e);
        return jsonResponse(
          {
            error: 'Le traitement de la transaction a échoué côté serveur. Rien n’a été modifié.',
            code: 'RPC_FAILED',
          },
          500,
          cors
        );
      }

      // -----------------------------------------------------------------------
      // NORMALISATION DU RESULTAT
      // -----------------------------------------------------------------------
      // `RETURNS TABLE` => PostgREST renvoie un TABLEAU de lignes.
      //
      // Un appel CORRECT produit exactement UNE ligne. Plusieurs lignes
      // signifient que la RPC a emis plusieurs verdicts pour une seule
      // operation : c'est le defaut de `RETURN QUERY` qui n'interrompt pas
      // l'execution. Dans ce cas on ne devine PAS lequel croire — on refuse,
      // et on verifie l'etat reel en base pour savoir si quelque chose a
      // change. Choisir la ligne « succes » reviendrait a masquer un defaut
      // d'integrite derriere un message de reussite.
      const lignes = Array.isArray(data) ? data : data ? [data] : [];

      if (lignes.length === 0) {
        // Aucun verdict recu : on ne SAIT pas ce qui s'est passe. On relit donc
        // l'etat reel en base, exactement comme pour un resultat ambigu, afin
        // que l'interface puisse afficher un statut confirme plutot qu'un
        // « refus » que rien ne justifie.
        const etat = await etatReel(transactionId);
        return jsonResponse(
          {
            error: 'Aucune réponse exploitable du serveur. Rien n’a été confirmé.',
            code: 'EMPTY_RESULT',
            transaction: etat,
          },
          502,
          cors
        );
      }

      if (lignes.length > 1) {
        console.error(
          '[jaspay-agent] RPC ambigue : ' + lignes.length + ' lignes pour une operation'
        );
        // On etablit l'etat REEL avant de repondre : c'est lui qui compte.
        const etat = await etatReel(transactionId);
        return jsonResponse(
          {
            error:
              'Le serveur a renvoyé un résultat incohérent. Le statut affiché a été relu depuis la base.',
            code: 'AMBIGUOUS_RESULT',
            transaction: etat,
          },
          502,
          cors
        );
      }

      const resultat = lignes[0];

      if (resultat.success !== true) {
        // Une erreur metier n'est JAMAIS un succes, et une erreur technique
        // n'est JAMAIS un rejet metier. Chaque code recoit son statut HTTP et
        // son message propre, sans repli generique.
        const MESSAGES = {
          ALREADY_PROCESSED:
            'Cette transaction a déjà été traitée. Actualisez la page pour voir son statut réel.',
          // Rejeu idempotent : la transaction est DEJA dans le statut demande.
          // Ce n'est ni un echec, ni un rejet financier : c'est une demande sans
          // effet. Le message doit le dire, sinon l'agent croit avoir echoue et
          // recommence, ce qui produit justement les doubles clics.
          SAME_STATUS:
            'Cette transaction possède déjà ce statut. Aucune modification n’a été nécessaire.',
          NOT_ASSIGNED:
            'Cette transaction n’est pas assignée à votre compte. Un administrateur doit vous l’assigner.',
          NOT_FOUND: 'Transaction introuvable ou supprimée.',
          INVALID_STATUS: 'Ce changement de statut n’est pas autorisé.',
          IDENTITY_MISMATCH: 'Identité de l’agent incohérente. Reconnectez-vous.',
        };
        const STATUTS = {
          ALREADY_PROCESSED: 409,
          // 409 Conflict : etat de la ressource incompatible avec la demande.
          // On ne renvoie PAS 400 (ce n'est pas une requete malformee) ni 500
          // (ce n'est pas une panne) : le client peut traiter ce cas a part.
          SAME_STATUS: 409,
          NOT_ASSIGNED: 403,
          NOT_FOUND: 404,
          INVALID_STATUS: 400,
          IDENTITY_MISMATCH: 403,
        };
        const code = resultat.error_code || null;
        // On joint l'etat REEL : apres un refus, l'interface doit afficher le
        // statut de la base, pas celui espere. C'est ce qui supprime
        // definitivement l'incoherence entre la ligne et le message.
        const etat = await etatReel(transactionId);
        return jsonResponse(
          {
            error: MESSAGES[code] || resultat.error_message || 'Ce changement de statut a été refusé.',
            code,
            transaction: etat,
          },
          STATUTS[code] || 400,
          cors
        );
      }

      return jsonResponse(
        {
          success: true,
          transaction: {
            id: resultat.transaction_id,
            old_status: resultat.old_status,
            new_status: resultat.new_status,
          },
        },
        200,
        cors
      );
      // Note : HTTP 200 est renvoye UNIQUEMENT ici, apres confirmation que
      // `success === true`. Aucune autre branche ne produit de 200.
    }

    return jsonResponse({ error: 'Route non trouvée' }, 404, cors);
  } catch (err) {
    console.error('[jaspay-agent] Erreur:', err && err.message ? err.message : err);
    return jsonResponse({ error: 'Erreur serveur' }, 500, cors);
  }
}

// Supabase Edge Runtime exige un appel explicite a Deno.serve.
Deno.serve(handler);
