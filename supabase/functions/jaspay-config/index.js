// JASpay — Edge Function : jaspay-config (VERSION PROPOSÉE)
// Remplace les routes Express :
//   GET /api/bookmakers
//   GET /api/payment-providers
//   GET /api/payment-methods
//   GET /api/health
//
// Lecture seule, pas de modification d'état.
//
// MODELE D'ACCES CONSERVE A L'IDENTIQUE :
//   La version d'origine utilisait la cle ANON + le JWT de l'utilisateur.
//   Les politiques RLS s'appliquaient donc reellement. Cette version fait
//   exactement la meme chose : cle ANON + JWT propage a PostgREST, pour que
//   RLS reste l'unique garde-fou. AUCUN usage de service_role ici.
//
// DIFFERENCES TECHNIQUES (obligatoires pour corriger le BOOT_ERROR) :
//   1. Deno.serve(handler) en fin de fichier (absent = BOOT_ERROR)
//   2. Aucun import CDN (l'import esm.sh casse le demarrage)
//   3. Routage : extraction du suffixe /api/... car req.url contient le
//      prefixe /functions/v1/jaspay-config (l'original renvoyait 404)

const ALLOWED_ORIGINS = [
  'https://jaspay.vercel.app',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
];

function buildCorsHeaders(origin) {
  const headers = {
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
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

// Extrait /api/... du chemin complet.
// req.url vaut /functions/v1/jaspay-config/api/bookmakers
// => renvoie /api/bookmakers
function extractApiPath(pathname) {
  let p = pathname.replace(/\/+$/, '');
  const idx = p.indexOf('/api/');
  if (idx >= 0) p = p.slice(idx);
  return p;
}

// En-tetes pour PostgREST : cle ANON + JWT utilisateur => RLS s'applique.
function anonHeaders(userToken) {
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  return {
    apikey: anonKey,
    Authorization: 'Bearer ' + (userToken || anonKey),
    'Content-Type': 'application/json',
  };
}

// GET PostgREST. Retourne le tableau JSON ou leve une erreur.
async function restGet(pathWithQuery, userToken) {
  const base = Deno.env.get('SUPABASE_URL');
  const res = await fetch(base + '/rest/v1/' + pathWithQuery, {
    headers: anonHeaders(userToken),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error('PostgREST ' + res.status + ' : ' + text);
  }

  const rows = await res.json();
  return Array.isArray(rows) ? rows : [];
}

// Verifie le JWT aupres du service Auth.
// Equivalent de supabase.auth.getUser(token) sans le SDK.
async function getUserIdFromToken(token) {
  if (!token) return null;

  const base = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');

  try {
    const res = await fetch(base + '/auth/v1/user', {
      headers: {
        apikey: anonKey,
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

async function handler(req) {
  const origin = req.headers.get('origin');
  const cors = buildCorsHeaders(origin);

  // Preflight CORS : avant toute logique metier.
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: cors });
  }

  // Seules les methodes GET sont autorisees (comportement conserve).
  if (req.method !== 'GET') {
    return jsonResponse({ error: 'Méthode non autorisée' }, 405, cors);
  }

  const url = new URL(req.url);
  const path = extractApiPath(url.pathname);

  // JWT depuis l'en-tete Authorization
  const authHeader = req.headers.get('Authorization');
  const userToken =
    authHeader && authHeader.startsWith('Bearer ') ? authHeader.substring(7) : null;

  let userId = null;
  if (userToken) {
    userId = await getUserIdFromToken(userToken);
  }

  try {
    // --- GET /api/health : public, pas d'authentification (comportement conserve) ---
    if (path === '/api/health') {
      return jsonResponse({ status: 'ok', service: 'jaspay-config' }, 200, cors);
    }

    // Toutes les routes de donnees exigent un utilisateur authentifie.
    if (!userId) {
      return jsonResponse({ error: 'Authentification requise' }, 401, cors);
    }

    // --- GET /api/bookmakers ---
    // Champs retournes et filtres identiques a l'original.
    if (path === '/api/bookmakers') {
      const query =
        'bookmakers?select=' +
        encodeURIComponent('id,name,technical_id,logo_url,is_active,display_order') +
        '&is_active=eq.true&order=display_order.asc';

      const rows = await restGet(query, userToken);

      return jsonResponse({ bookmakers: rows || [] }, 200, cors);
    }

    // --- GET /api/payment-providers ---
    // Champs retournes et filtres identiques a l'original.
    if (path === '/api/payment-providers') {
      const query =
        'payment_providers?select=' +
        encodeURIComponent(
          'id,name,technical_id,is_active,supports_deposit,supports_withdrawal,ussd_instructions'
        ) +
        '&is_active=eq.true';

      const rows = await restGet(query, userToken);

      return jsonResponse({ providers: rows || [] }, 200, cors);
    }

    // --- GET /api/payment-methods?bookmakerId=...[&direction=deposit|withdrawal] ---
    // Embed provider:payment_providers conserve a l'identique.
    //
    // AJOUT : chaque methode porte desormais `instruction`, resolue ICI.
    //
    //   Pourquoi. Le frontend cherchait `requires_receipt` sur la methode de
    //   paiement. Or la regle ne vit pas dans payment_methods : elle vit dans
    //   payment_instructions, qui porte aussi le code USSD et le numero
    //   marchand. payment_methods ne possede meme pas cette colonne. La
    //   condition etait donc toujours fausse et la preuve de depot n'etait
    //   jamais exigee, alors qu'en base Mixx by Yas exige un recu.
    //
    //   Regle de resolution, du plus specifique au plus general :
    //     1. instruction du couple (operateur, direction, bookmaker) ;
    //     2. a defaut, instruction generique (bookmaker_id IS NULL) du couple
    //        (operateur, direction).
    //   Aucune autre combinaison n'est acceptee : une instruction generique
    //   d'un operateur ne peut jamais s'appliquer a un autre operateur, car
    //   provider_id est un critere obligatoire de la requete.
    //
    //   Une seule source de verite (payment_instructions), aucune copie de la
    //   regle dans une autre table.
    //
    //   Les instructions ne sont pas servies telles quelles a tous les
    //   clients : seules celles des operateurs actifs et des methodes
    //   retournees sont jointes, et seules les instructions actives.
    if (path === '/api/payment-methods') {
      const bookmakerId = url.searchParams.get('bookmakerId');
      const directionParam = url.searchParams.get('direction');
      const direction =
        directionParam === 'withdrawal' || directionParam === 'deposit'
          ? directionParam
          : 'deposit';

      const select =
        'id,is_active,min_amount,max_amount,fee_percent,fee_fixed,' +
        'provider:payment_providers(id,name,technical_id,is_active,supports_deposit,supports_withdrawal,ussd_instructions)';

      let query = 'payment_methods?select=' + encodeURIComponent(select) + '&is_active=eq.true';

      if (bookmakerId) {
        query += '&bookmaker_id=eq.' + encodeURIComponent(bookmakerId);
      }

      const rows = await restGet(query, userToken);
      const toutesLesMethodes = Array.isArray(rows) ? rows : [];

      // ---------------------------------------------------------------------
      // DEUX FILTRES QUI MANQUAIENT
      // ---------------------------------------------------------------------
      // 1. `payment_methods.is_active` ne suffit pas : une methode peut rester
      //    active alors que son OPERATEUR a ete desactive. Constate en
      //    production le 2026-12-05 : Flooz et Orange Money sont inactifs mais
      //    leurs methodes restaient actives, donc l interface proposait un
      //    operateur indisponible.
      //
      // 2. `supports_deposit` / `supports_withdrawal` n'etaient pas lus ici.
      //    Une methode de retrait pouvait donc apparaitre pour un operateur qui
      //    ne prend pas en charge les retraits. Le controle existait a la
      //    creation de transaction, mais l utilisateur voyait l option.
      //
      // Les deux filtres sont appliques ICI, dans le sens de l operation
      // demandee. Les operateurs sans methode active pour ce bookmaker et cette
      // direction ne sont donc plus proposes.
      const cleCapacite = direction === 'withdrawal' ? 'supports_withdrawal' : 'supports_deposit';

      const methods = toutesLesMethodes.filter((m) => {
        const op = m.provider;
        if (!op) return false;
        if (op.is_active !== true) return false;
        return op[cleCapacite] === true;
      });

      // Toutes les instructions actives de la direction demandee, en une
      // requete. Le filtrage par operateur et par bookmaker se fait ensuite,
      // en memoire, avec un ordre de priorite explicite.
      let instructions = [];
      try {
        const iQuery =
          'payment_instructions?select=' +
          encodeURIComponent(
            'provider_id,bookmaker_id,direction,ussd_code,merchant_number,merchant_name,requires_receipt,note,is_active'
          ) +
          '&is_active=eq.true' +
          '&direction=eq.' +
          encodeURIComponent(direction);

        instructions = await restGet(iQuery, userToken);
      } catch (err) {
        // Une table absente (base reconstruite sans migration) ou une erreur
        // PostgREST ne doit pas casser tout le parcours de depot. On degrade
        // proprement : aucune instruction, donc aucun recu exige. Le serveur
        // de creation de transaction refait le controle de son cote et
        // refusera un depot sans preuve si l'instruction existe reellement.
        console.error(
          '[jaspay-config] Instructions de paiement indisponibles :',
          err && err.message ? err.message : err
        );
        instructions = [];
      }

      const instructionsList = Array.isArray(instructions) ? instructions : [];

      // Instruction applicable a une methode : la plus specifique d'abord.
      const instructionDe = (providerId, bkId) => {
        const candidates = instructionsList.filter((i) => i.provider_id === providerId);

        const specifique = candidates.find(
          (i) => i.bookmaker_id && bkId && i.bookmaker_id === bkId
        );
        if (specifique) return specifique;

        const generique = candidates.find((i) => !i.bookmaker_id);
        if (generique) return generique;

        // Instruction propre a un AUTRE bookmaker : elle ne s'applique pas.
        return null;
      };

      const methodsWithInstruction = methods.map((m) => {
        const providerId = m && m.provider ? m.provider.id : null;
        const inst = providerId ? instructionDe(providerId, m.bookmaker_id || bookmakerId) : null;

        return {
          ...m,
          // La regle est portee par l'instruction, source unique de verite.
          requires_receipt: Boolean(inst && inst.requires_receipt),
          instruction: inst
            ? {
                ussd_code: inst.ussd_code || null,
                merchant_number: inst.merchant_number || null,
                merchant_name: inst.merchant_name || null,
                requires_receipt: Boolean(inst.requires_receipt),
                note: inst.note || null,
                direction: inst.direction,
                // Vrai si l'instruction ne depend pas du bookmaker.
                generique: !inst.bookmaker_id,
              }
            : null,
        };
      });

      return jsonResponse({ methods: methodsWithInstruction, direction }, 200, cors);
    }

    return jsonResponse({ error: 'Route non trouvée' }, 404, cors);
  } catch (err) {
    console.error('[jaspay-config] Erreur:', err && err.message ? err.message : err);
    return jsonResponse({ error: 'Erreur serveur' }, 500, cors);
  }
}

// Supabase Edge Runtime exige un appel explicite a Deno.serve.
Deno.serve(handler);
