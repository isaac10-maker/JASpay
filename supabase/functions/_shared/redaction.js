// =============================================================================
// Redaction des donnees sensibles.
//
// OBJET
//   Empecher qu'un secret traverse une reponse HTTP ou un journal d'audit par
//   simple propagation d'objet : `select *` qui remonte un OTP, `details` d'un
//   evenement recopie tel quel dans une liste, message d'erreur compose a
//   partir du corps de la requete.
//
// PRINCIPE
//   Deux operations distinctes, volontairement separees :
//     - `masquerChamps`  : remplace la valeur par un masque, en CONSERVANT la
//       cle. L'interface peut afficher « ••••1234 » et l'agent sait qu'un OTP
//       existe sans en connaitre la valeur.
//     - `retirerChamps`  : supprime la cle. Utilise quand la seule presence du
//       champ n'a aucun interet fonctionnel.
//
//   Les deux sont recursives et ne modifient jamais l'objet d'entree.
//
// PORTEE
//   Ce module ne decide pas QUAND rediger : il fournit l'outil. Les appelants
//   choisissent, et documentent leur choix a l'endroit de l'appel.
// =============================================================================

// Noms de champs sensibles, compares en minuscules et sans separateurs.
// `motdepasse`, `mot_de_passe` et `motDePasse` sont donc equivalents.
const CHAMPS_SENSIBLES = [
  'bookmakerotpcode',
  'otp',
  'otpcode',
  'codeotp',
  'pin',
  'pinmobile',
  'password',
  'motdepasse',
  'passwd',
  'secret',
  'token',
  'accesstoken',
  'refreshtoken',
  'apikey',
  'authorization',
  'servicerolekey',
  'merchantnumber',
  'numeromarchand',
];

function normaliser(nom) {
  return String(nom).toLowerCase().replace(/[^a-z0-9]/g, '');
}

// Prefixes courants des champs qui recopient un secret sous un autre nom :
// `old_pin`, `previous_token`, `current_otp` doivent etre masques comme le
// champ d'origine. La correspondance est exacte sur le reste du nom, ce qui
// evite les faux positifs d'une simple recherche de sous-chaine.
const PREFIXES_VARIANTE = ['old', 'new', 'previous', 'prev', 'current', 'cur', 'next'];

export function estChampSensible(nom) {
  const n = normaliser(nom);
  if (CHAMPS_SENSIBLES.includes(n)) return true;

  for (const prefixe of PREFIXES_VARIANTE) {
    if (n.startsWith(prefixe) && CHAMPS_SENSIBLES.includes(n.slice(prefixe.length))) {
      return true;
    }
  }

  return false;
}

// Masque une valeur en ne laissant voir que ses 4 derniers caracteres.
// Une valeur trop courte est entierement masquee : afficher les 4 derniers
// caracteres d'un code a 4 chiffres reviendrait a l'afficher en clair.
export function masqueValeur(valeur) {
  if (valeur === null || valeur === undefined || valeur === '') return valeur;
  const texte = String(valeur);
  if (texte.length <= 4) return '•'.repeat(Math.max(texte.length, 4));
  return '•'.repeat(Math.min(texte.length - 4, 8)) + texte.slice(-4);
}

/**
 * Parcours recursif d'une structure JSON.
 * `visiteur(cle, valeur)` renvoie la nouvelle valeur, ou `undefined` pour
 * supprimer la cle.
 */
function parcourir(valeur, visiteur, cle) {
  if (Array.isArray(valeur)) {
    return valeur.map((element) => parcourir(element, visiteur, cle));
  }

  if (valeur && typeof valeur === 'object') {
    const sortie = {};
    for (const [k, v] of Object.entries(valeur)) {
      const transformee = parcourir(v, visiteur, k);
      if (transformee !== undefined) sortie[k] = transformee;
    }
    return sortie;
  }

  return visiteur(cle, valeur);
}

/** Remplace la valeur des champs sensibles par un masque. Conserve les cles. */
export function masquerChamps(objet) {
  return parcourir(objet, (cle, valeur) => {
    if (cle !== undefined && estChampSensible(cle)) return masqueValeur(valeur);
    return valeur;
  });
}

/** Supprime les champs sensibles. La cle disparait de la structure. */
export function retirerChamps(objet) {
  return parcourir(objet, (cle, valeur) => {
    if (cle !== undefined && estChampSensible(cle)) return undefined;
    return valeur;
  });
}

/**
 * Redige un message libre : certains messages d'erreur recopient le corps de
 * la requete. On remplace toute suite de 4 a 8 chiffres isolee, qui est la
 * forme d'un OTP ou d'un code, par un masque.
 *
 * Volontairement conservateur : on ne touche pas aux nombres plus longs (un
 * numero de telephone tronque resterait lisible et utile au diagnostic).
 */
export function redigerMessage(message) {
  if (typeof message !== 'string') return message;
  return message.replace(/(?<![0-9])[0-9]{4,8}(?![0-9])/g, '••••');
}

// Champs sensibles exposes a l'agent : il a besoin de savoir qu'un OTP existe
// pour honorer un retrait en especes, mais pas de le lire dans une liste.
// (L'agent saisit l'OTP chez le bookmaker ; le stockage sert de trace, pas de
// source de lecture.)
export { CHAMPS_SENSIBLES };
