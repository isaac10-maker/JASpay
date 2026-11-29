// JASpay — Edge Function : jaspay-rate-limit
//
// Limitation des tentatives d'authentification.
//
// PLAFOND PAR E-MAIL : 3 tentatives échouées maximum par e-mail sur 5 minutes.
// PLAFOND PAR IP     : 15 échecs maximum par IP, toutes adresses e-mail
//                      confondues, sur 5 minutes.
// Au-delà : HTTP 429 + "Trop de tentatives erronées, ressayez dans 5min".
//
// API (POST, JSON) : { email, attempt_type?, action? }
//   action = "check"  (défaut) -> vérifie sans incrémenter
//   action = "record"          -> enregistre une tentative échouée
//   action = "reset"           -> efface le compteur (connexion réussie)
//
// SÉCURITÉ (correctif du 2026-11-29, suite à audit) :
//   1. "reset" EXIGE un jeton d'authentification valide, et n'efface le
//      compteur que si l'e-mail du compte connecté est celui visé.
//      Sans jeton -> 401. Jeton valide, e-mail différent -> 403.
//      Cela interdit le contournement anonyme du plafond.
//   2. Clé de comptage : e-mail normalisé + adresse IP réelle
//      (cf-connecting-ip fourni par la plateforme, sinon première valeur
//      de x-forwarded-for). Plus de lecture brute de x-forwarded-for.
//   3. Validation d'e-mail stricte (RFC simplifiée), longueur max 254,
//      local part max 64. Implémentée SANS expression régulière et SANS
//      aucun antislash dans le fichier.
//
// AUCUNE dépendance externe : appels PostgREST via fetch natif.
// L'import du SDK via CDN provoquait un BOOT_ERROR au démarrage du runtime.
//
// CORS : répond au preflight OPTIONS (204) et ajoute les en-têtes CORS à
// TOUTES les réponses, y compris les erreurs.
//
// Sécurité : verify_jwt = false au niveau plateforme car les actions
// "check" et "record" sont appelées par un visiteur non authentifié avant
// la connexion. L'action "reset", elle, vérifie explicitement le jeton.
// L'accès base utilise SUPABASE_SERVICE_ROLE_KEY, confiné à cette fonction.
// Rien n'est exposé au client au-delà de { allowed, remaining }.
// La table rate_limit_attempts n'a AUCUNE politique RLS : elle est
// inaccessible avec les clés anon/authenticated.

const MAX_ATTEMPTS = 3;
const MAX_ATTEMPTS_PER_IP = 15;
const WINDOW_MINUTES = 5;
const MAX_EMAIL_LENGTH = 254;
const MAX_LOCAL_PART_LENGTH = 64;
const UNKNOWN_IP = 'unknown';

const ALLOWED_ORIGINS = [
  'https://jaspay.vercel.app',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
];

// Caractères spéciaux tolérés dans la partie locale d'une adresse (RFC 5322 simplifié).
const LOCAL_SPECIALS = "!#$%&'*+/=?^_`{|}~.-";
// Caractères tolérés dans un label de domaine.
const DOMAIN_EXTRA = '-';

function isAsciiLetter(ch) {
  return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z');
}

function isAsciiDigit(ch) {
  return ch >= '0' && ch <= '9';
}

function isAsciiAlphanumeric(ch) {
  return isAsciiLetter(ch) || isAsciiDigit(ch);
}

/**
 * Valide et normalise une adresse e-mail.
 * Retourne la forme normalisée (trim + minuscules) ou null si invalide.
 * Aucune expression régulière : uniquement des tests de caractères.
 */
function normalizeEmail(raw) {
  if (typeof raw !== 'string') return null;

  const trimmed = raw.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_EMAIL_LENGTH) return null;

  // Un seul arobase, ni en tête ni en queue.
  const atIndex = trimmed.indexOf('@');
  if (atIndex <= 0 || atIndex !== trimmed.lastIndexOf('@')) return null;

  const local = trimmed.slice(0, atIndex);
  const domain = trimmed.slice(atIndex + 1);

  // --- Partie locale ---
  if (local.length === 0 || local.length > MAX_LOCAL_PART_LENGTH) return null;
  if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) return null;
  for (const ch of local) {
    if (!isAsciiAlphanumeric(ch) && !LOCAL_SPECIALS.includes(ch)) return null;
  }

  // --- Domaine ---
  if (domain.length === 0 || domain.length > MAX_EMAIL_LENGTH - atIndex - 1) return null;
  const labels = domain.split('.');
  if (labels.length < 2) return null;
  for (const label of labels) {
    if (label.length === 0 || label.length > 63) return null;
    if (label.startsWith('-') || label.endsWith('-')) return null;
    for (const ch of label) {
      if (!isAsciiAlphanumeric(ch) && !DOMAIN_EXTRA.includes(ch)) return null;
    }
  }

  // Le domaine de premier niveau doit être alphabétique (au moins 2 lettres).
  const tld = labels[labels.length - 1];
  if (tld.length < 2) return null;
  for (const ch of tld) {
    if (!isAsciiLetter(ch)) return null;
  }

  return trimmed.toLowerCase();
}

/** Adresse IP de l'appelant : en-tête plateforme d'abord, puis x-forwarded-for. */
function extractIp(req) {
  const platformIp = req.headers.get('cf-connecting-ip');
  if (platformIp && platformIp.trim() !== '') return platformIp.trim();

  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0].trim();
    if (first !== '') return first;
  }

  return UNKNOWN_IP;
}

function buildCorsHeaders(origin) {
  const headers = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };

  if (origin && ALLOWED_ORIGINS.includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }

  return headers;
}

function jsonResponse(body, status, cors) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });
}

// Appel PostgREST direct avec la clé service_role (usage strictement interne).
function restHeaders() {
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  return {
    apikey: serviceKey,
    Authorization: 'Bearer ' + serviceKey,
    'Content-Type': 'application/json',
  };
}

function restUrl(query) {
  const base = Deno.env.get('SUPABASE_URL');
  return base + '/rest/v1/rate_limit_attempts' + query;
}

function windowStartIso() {
  return new Date(Date.now() - WINDOW_MINUTES * 60 * 1000).toISOString();
}

async function countAttemptsByEmail(email, attemptType, windowStart) {
  const query =
    '?email=eq.' +
    encodeURIComponent(email) +
    '&attempt_type=eq.' +
    encodeURIComponent(attemptType) +
    '&created_at=gte.' +
    encodeURIComponent(windowStart) +
    '&select=id';

  const res = await fetch(restUrl(query), { headers: restHeaders() });

  if (!res.ok) {
    const text = await res.text();
    throw new Error('PostgREST count ' + res.status + ' : ' + text);
  }

  const rows = await res.json();
  return Array.isArray(rows) ? rows.length : 0;
}

/** Nombre d'échecs attribués à une IP, toutes adresses e-mail confondues. */
async function countAttemptsByIp(ip, windowStart) {
  const query =
    '?ip_address=eq.' +
    encodeURIComponent(ip) +
    '&created_at=gte.' +
    encodeURIComponent(windowStart) +
    '&select=id';

  const res = await fetch(restUrl(query), { headers: restHeaders() });

  if (!res.ok) {
    const text = await res.text();
    throw new Error('PostgREST count ip ' + res.status + ' : ' + text);
  }

  const rows = await res.json();
  return Array.isArray(rows) ? rows.length : 0;
}

async function insertAttempt(email, attemptType, ipAddress) {
  const res = await fetch(restUrl(''), {
    method: 'POST',
    headers: { ...restHeaders(), Prefer: 'return=minimal' },
    body: JSON.stringify({ email, attempt_type: attemptType, ip_address: ipAddress }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error('PostgREST insert ' + res.status + ' : ' + text);
  }
}

async function deleteAttempts(email, attemptType) {
  const query =
    '?email=eq.' +
    encodeURIComponent(email) +
    '&attempt_type=eq.' +
    encodeURIComponent(attemptType);

  const res = await fetch(restUrl(query), {
    method: 'DELETE',
    headers: { ...restHeaders(), Prefer: 'return=minimal' },
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error('PostgREST delete ' + res.status + ' : ' + text);
  }
}

/**
 * Vérifie un jeton d'accès auprès de /auth/v1/user et retourne l'utilisateur.
 * Retourne null si le jeton est absent, malformé, expiré ou révoqué.
 */
async function getUserFromToken(token) {
  const base = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');

  const res = await fetch(base + '/auth/v1/user', {
    headers: {
      Authorization: 'Bearer ' + token,
      apikey: anonKey,
    },
  });

  if (!res.ok) return null;

  let user = null;
  try {
    user = await res.json();
  } catch {
    return null;
  }

  if (!user || !user.id) return null;
  return user;
}

function blockedResponse(cors, detail) {
  return jsonResponse(
    {
      allowed: false,
      remaining: 0,
      error: 'Trop de tentatives erronées, ressayez dans 5min',
      retry_after: WINDOW_MINUTES * 60,
      ...(detail ? { reason: detail } : {}),
    },
    429,
    cors
  );
}

async function handler(req) {
  const origin = req.headers.get('origin');
  const cors = buildCorsHeaders(origin);

  // Preflight CORS : répondre TOUJOURS, avant toute logique métier.
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cors });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Méthode non autorisée' }, 405, cors);
  }

  try {
    let payload;
    try {
      payload = await req.json();
    } catch {
      return jsonResponse({ error: 'Corps JSON invalide' }, 400, cors);
    }

    const { email, attempt_type = 'login', action = 'check' } = payload || {};

    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail) {
      return jsonResponse({ error: 'Adresse e-mail valide requise' }, 400, cors);
    }

    if (!['check', 'record', 'reset'].includes(action)) {
      return jsonResponse({ error: 'Action inconnue' }, 400, cors);
    }

    const ipAddress = extractIp(req);
    const windowStart = windowStartIso();

    // ------------------------------------------------------------------
    // reset : exige un jeton, et seulement pour son propre e-mail.
    // ------------------------------------------------------------------
    if (action === 'reset') {
      const authHeader = req.headers.get('Authorization');
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return jsonResponse(
          { error: "Token d'authentification requis pour réinitialiser le compteur" },
          401,
          cors
        );
      }

      const token = authHeader.substring(7).trim();
      if (token === '') {
        return jsonResponse({ error: "Token d'authentification requis" }, 401, cors);
      }

      const user = await getUserFromToken(token);
      if (!user) {
        return jsonResponse({ error: 'Token invalide ou expiré' }, 401, cors);
      }

      const tokenEmail = normalizeEmail(user.email);
      if (!tokenEmail || tokenEmail !== normalizedEmail) {
        return jsonResponse(
          { error: 'Réinitialisation refusée : cet e-mail ne correspond pas au compte connecté' },
          403,
          cors
        );
      }

      await deleteAttempts(normalizedEmail, attempt_type);
      return jsonResponse({ ok: true, allowed: true, remaining: MAX_ATTEMPTS }, 200, cors);
    }

    // ------------------------------------------------------------------
    // record : incrémente le compteur.
    // ------------------------------------------------------------------
    if (action === 'record') {
      // Plafond par IP AVANT écriture : un attaquant ne peut pas saturer la table.
      if (ipAddress !== UNKNOWN_IP) {
        const ipCountBefore = await countAttemptsByIp(ipAddress, windowStart);
        if (ipCountBefore >= MAX_ATTEMPTS_PER_IP) {
          return blockedResponse(cors, 'ip_limit');
        }
      }

      await insertAttempt(normalizedEmail, attempt_type, ipAddress);
    }

    // ------------------------------------------------------------------
    // check (et relecture après record) : compte les tentatives.
    // ------------------------------------------------------------------
    const attemptCount = await countAttemptsByEmail(normalizedEmail, attempt_type, windowStart);

    if (attemptCount >= MAX_ATTEMPTS) {
      return blockedResponse(cors, 'email_limit');
    }

    if (ipAddress !== UNKNOWN_IP) {
      const ipCount = await countAttemptsByIp(ipAddress, windowStart);
      if (ipCount >= MAX_ATTEMPTS_PER_IP) {
        return blockedResponse(cors, 'ip_limit');
      }
    }

    return jsonResponse(
      { ok: true, allowed: true, remaining: MAX_ATTEMPTS - attemptCount },
      200,
      cors
    );
  } catch (err) {
    console.error('[rate-limit] Exception :', err && err.message ? err.message : err);
    return jsonResponse({ error: 'Erreur interne du serveur' }, 500, cors);
  }
}

// Supabase Edge Runtime exige un appel explicite à Deno.serve.
Deno.serve(handler);
