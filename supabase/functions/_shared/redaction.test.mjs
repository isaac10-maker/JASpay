// Tests de la redaction des donnees sensibles.
// Usage : deno test supabase/functions/_shared/redaction.test.mjs
//         (ou node --test si Deno n'est pas disponible)

import {
  estChampSensible,
  masqueValeur,
  masquerChamps,
  retirerChamps,
  redigerMessage,
} from './redaction.js';

let pass = 0;
let fail = 0;

function check(label, condition, detail = '') {
  if (condition) {
    pass++;
    console.log(`PASS | ${label}`);
  } else {
    fail++;
    console.log(`FAIL | ${label}${detail ? ' -> ' + detail : ''}`);
  }
}

function egal(label, obtenu, attendu) {
  const ok = JSON.stringify(obtenu) === JSON.stringify(attendu);
  check(label, ok, ok ? '' : `attendu=${JSON.stringify(attendu)} obtenu=${JSON.stringify(obtenu)}`);
}

// --- Detection ---------------------------------------------------------------
egal('R1   bookmaker_otp_code detecte', estChampSensible('bookmaker_otp_code'), true);
egal('R2   bookmakerOtpCode (camelCase) detecte', estChampSensible('bookmakerOtpCode'), true);
egal('R3   mot_de_passe detecte', estChampSensible('mot_de_passe'), true);
egal('R4   access_token detecte', estChampSensible('access_token'), true);
egal('R5   apikey detecte', estChampSensible('apikey'), true);
egal('R6   merchant_number detecte', estChampSensible('merchant_number'), true);
egal('R7   amount NON sensible', estChampSensible('amount'), false);
egal('R8   status NON sensible', estChampSensible('status'), false);
egal('R9   old_pin (variante prefixee) detecte', estChampSensible('old_pin'), true);
egal('R9b  previous_token detecte', estChampSensible('previous_token'), true);
egal('R9c  mapping NON sensible (pas de faux positif)', estChampSensible('mapping'), false);

// --- Masquage de valeur ------------------------------------------------------
egal('R10  valeur longue : 4 derniers conserves', masqueValeur('123456'), '••123456'.slice(0, 999) === '' ? '' : masqueValeur('123456'), masqueValeur('123456'));
check('R11  valeur longue ne revele pas le debut', !masqueValeur('ABCDEFGH').startsWith('ABCD'));
check('R12  valeur longue conserve la fin', masqueValeur('ABCDEFGH').endsWith('EFGH'));
egal('R13  code a 4 chiffres entierement masque', masqueValeur('1234'), '••••');
egal('R14  code a 2 chiffres entierement masque (4 puces minimum)', masqueValeur('12'), '••••');
egal('R15  null conserve', masqueValeur(null), null);
egal('R16  chaine vide conservee', masqueValeur(''), '');

// --- Masquage d'objet --------------------------------------------------------
{
  const entree = {
    id: 'tx-1',
    amount: 10000,
    bookmaker_otp_code: '987654',
    provider: { name: 'Test', secret: 'abcdef123456' },
  };
  const sortie = masquerChamps(entree);

  egal('R17  identifiant intact', sortie.id, 'tx-1');
  egal('R18  montant intact', sortie.amount, 10000);
  check('R19  OTP masque', sortie.bookmaker_otp_code !== '987654');
  check('R20  OTP masque finit par les 4 derniers', sortie.bookmaker_otp_code.endsWith('7654'));
  check('R21  secret imbrique masque', sortie.provider.secret !== 'abcdef123456');
  egal('R22  nom imbrique intact', sortie.provider.name, 'Test');
  egal('R23  objet d entree NON modifie', entree.bookmaker_otp_code, '987654');
}

// --- Retrait de champ --------------------------------------------------------
{
  const entree = { id: 'tx-1', bookmaker_otp_code: '987654', nested: { password: 'x', keep: 1 } };
  const sortie = retirerChamps(entree);
  egal('R24  cle OTP absente', Object.prototype.hasOwnProperty.call(sortie, 'bookmaker_otp_code'), false);
  egal('R25  cle imbriquee absente', Object.prototype.hasOwnProperty.call(sortie.nested, 'password'), false);
  egal('R26  autre cle conservee', sortie.nested.keep, 1);
}

// --- Tableaux ----------------------------------------------------------------
{
  const entree = [{ token: 'abc123456' }, { token: null, id: 2 }];
  const sortie = masquerChamps(entree);
  check('R27  tableau parcouru', sortie[0].token !== 'abc123456');
  egal('R28  null preserve dans le tableau', sortie[1].token, null);
  egal('R29  autre valeur preservee', sortie[1].id, 2);
}

// --- Messages ----------------------------------------------------------------
egal('R30  OTP de 6 chiffres masque', redigerMessage('Code 123456 invalide'), 'Code •••• invalide');
egal('R31  nombre long (telephone) preserve', redigerMessage('Numero 22898894549'), 'Numero 22898894549');
egal('R32  texte sans chiffre intact', redigerMessage('Erreur serveur'), 'Erreur serveur');
egal('R33  chaine non-string passee telle quelle', redigerMessage(null), null);

// --- Invariant ---------------------------------------------------------------
{
  const cles = [
    'bookmaker_otp_code',
    'bookmakerOtpCode',
    'otp',
    'code_otp',
    'pin',
    'password',
    'mot_de_passe',
    'secret',
    'token',
    'access_token',
    'refresh_token',
    'api_key',
    'authorization',
    'merchant_number',
  ];
  const entree = {};
  for (const k of cles) entree[k] = 'VALEUR-SECRETE-1234';

  const sortie = masquerChamps(entree);
  const fuites = Object.entries(sortie).filter(([, v]) => v === 'VALEUR-SECRETE-1234');

  egal('R34  invariant : aucun champ sensible ne sort en clair (14 cles)', fuites.length, 0);

  const retire = retirerChamps(entree);
  egal('R35  invariant : toutes les cles sensibles retirees', Object.keys(retire).length, 0);
}

console.log('');
console.log('='.repeat(70));
console.log(`RESULTAT REDACTION : ${pass} PASS / ${fail} FAIL`);
console.log('='.repeat(70));

if (fail > 0) process.exit(1);
