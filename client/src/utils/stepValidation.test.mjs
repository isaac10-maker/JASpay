import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ETAPES_DEPOT,
  ETAPES_RETRAIT,
  invaliderDependants,
  peutAllerA,
  validerEtape,
} from './stepValidation.js';

// Verrouille le verrouillage des etapes : chaque regle correspond a un cas
// reellement observe avant correction (« Suivant » avancait sans rien valider).

const BOOKMAKERS = [
  { id: 'b1', name: '1xBet' },
  { id: 'b2', name: 'MelBet' },
];
const METHODES = [
  { provider: { id: 'p-mixx', name: 'Mixx by Yas' }, min_amount: 500, max_amount: 500000 },
  { provider: { id: 'p-moov', name: 'Moov Money' }, min_amount: 1000, max_amount: 200000 },
];
const CTX = { bookmakers: BOOKMAKERS, paymentMethods: METHODES };
const FORM = {
  bookmaker_id: 'b1',
  bookmaker_account_id: 'ACCT-001',
  amount: '5000',
  payment_provider_id: 'p-mixx',
  phone_number: '70000000',
  transaction_reference: '',
  payment_proof_path: '',
};

test('les ordres d etapes sont ceux du code, non retouches', () => {
  assert.equal(ETAPES_DEPOT.length, 7);
  assert.equal(ETAPES_DEPOT.length, 7); // 7 etapes, confirmation incluse
  assert.equal(ETAPES_RETRAIT.length, 8); // 8 etapes, confirmation incluse
  assert.deepEqual(ETAPES_DEPOT.slice(0, 3), ['bookmaker', 'account', 'amount']);
  // Ville et point appartiennent a UNE seule etape dans Withdraw.jsx.
  assert.ok(ETAPES_RETRAIT.includes('retrait_especes'));
  assert.equal(ETAPES_RETRAIT.includes('city'), false);
});

test('bookmaker : refus si aucun choix', () => {
  const r = validerEtape('bookmaker', { ...FORM, bookmaker_id: '' }, CTX);
  assert.equal(r.champ, 'bookmaker_id');
  assert.match(r.message, /choisir un bookmaker/i);
});

test('bookmaker : refus si l identifiant ne correspond a aucun bookmaker reel', () => {
  const r = validerEtape('bookmaker', { ...FORM, bookmaker_id: 'fabrique' }, CTX);
  assert.equal(r.champ, 'bookmaker_id');
  assert.match(r.message, /plus disponible/i);
});

test('bookmaker : accepte un choix reel', () => {
  assert.equal(validerEtape('bookmaker', FORM, CTX), null);
});

test('account : refus si vide, si espaces seuls, ou trop court', () => {
  for (const v of ['', '   ', 'A']) {
    const r = validerEtape('account', { ...FORM, bookmaker_account_id: v }, CTX);
    assert.equal(r.champ, 'bookmaker_account_id', `valeur « ${v} »`);
  }
  assert.equal(validerEtape('account', FORM, CTX), null);
});

test('account : depend du bookmaker (on ne saisit pas un compte sans bookmaker)', () => {
  const r = validerEtape('account', { ...FORM, bookmaker_id: '', bookmaker_account_id: 'X1' }, CTX);
  assert.equal(r.champ, 'bookmaker_id');
});

test('amount : refuse vide, zero, negatif, lettres et exponentielle', () => {
  for (const v of ['', ' ', '0', '-100', 'abc', '5000e', '1e9', '5,5,5']) {
    const r = validerEtape('amount', { ...FORM, amount: v }, CTX);
    assert.equal(r.champ, 'amount', `valeur « ${v} » devrait etre refusee`);
  }
});

test('amount : applique les bornes reelles des methodes', () => {
  // min global = 500, max global = 500000
  assert.equal(validerEtape('amount', { ...FORM, amount: '400' }, CTX).champ, 'amount');
  assert.match(validerEtape('amount', { ...FORM, amount: '400' }, CTX).message, /minimum/i);
  assert.equal(validerEtape('amount', { ...FORM, amount: '600000' }, CTX).champ, 'amount');
  assert.match(validerEtape('amount', { ...FORM, amount: '600000' }, CTX).message, /maximum/i);
  assert.equal(validerEtape('amount', { ...FORM, amount: '500' }, CTX), null);
  assert.equal(validerEtape('amount', { ...FORM, amount: '500000' }, CTX), null);
});

test('amount : sans methode chargee, seules les regles de forme s appliquent', () => {
  assert.equal(validerEtape('amount', { ...FORM, amount: '5000' }, { bookmakers: BOOKMAKERS }), null);
});

test('operator : refus si aucun operateur selectionne', () => {
  const r = validerEtape('operator', { ...FORM, payment_provider_id: '' }, CTX);
  assert.equal(r.champ, 'payment_provider_id');
  assert.match(r.message, /sélectionner un opérateur/i);
});

test('operator : refus pendant le chargement', () => {
  const r = validerEtape('operator', FORM, { ...CTX, methodsLoading: true });
  assert.equal(r.champ, 'payment_provider_id');
  assert.match(r.message, /chargement/i);
});

test('operator : refus d un operateur incompatible avec le bookmaker', () => {
  const r = validerEtape(
    'operator',
    { ...FORM, payment_provider_id: 'p-inconnu' },
    CTX
  );
  assert.equal(r.champ, 'payment_provider_id');
  assert.match(r.message, /pas disponible pour ce bookmaker/i);
});

test('operator : refus si la regle de preuve est inconnue', () => {
  const r = validerEtape('operator', FORM, { ...CTX, regleInconnue: true });
  assert.equal(r.champ, 'payment_provider_id');
  assert.match(r.message, /n’ont pas pu être vérifiées/i);
});

test('operator : accepte un operateur reellement propose', () => {
  assert.equal(validerEtape('operator', FORM, CTX), null);
});

test('phone : refus si vide ou trop court', () => {
  for (const v of ['', '  ', '123', '12 34']) {
    assert.equal(validerEtape('phone', { ...FORM, phone_number: v }, CTX).champ, 'phone_number');
  }
  for (const v of ['70000000', '+228 70 00 00 00', '70-00-00-00']) {
    assert.equal(validerEtape('phone', { ...FORM, phone_number: v }, CTX), null, v);
  }
});

test('retrait especes : ville ET point obligatoires dans la meme etape', () => {
  assert.equal(
    validerEtape('retrait_especes', { ...FORM, withdrawal_city: '' }, CTX).champ,
    'withdrawal_city'
  );
  assert.equal(
    validerEtape('retrait_especes', { ...FORM, withdrawal_city: 'Bobo', withdrawal_point: '' }, CTX).champ,
    'withdrawal_point'
  );
  assert.equal(
    validerEtape(
      'retrait_especes',
      { ...FORM, withdrawal_city: 'Bobo-Dioulasso', withdrawal_point: 'Agence centre' },
      CTX
    ),
    null
  );
});

test('summary : la preuve exigee bloque, la preuve fournie laisse passer', () => {
  const ctx = { ...CTX, preuveRequise: true };
  assert.equal(validerEtape('summary', { ...FORM, payment_proof_path: '' }, ctx).champ, 'payment_proof_path');
  assert.equal(validerEtape('summary', { ...FORM, payment_proof_path: 'u/preuve.jpg' }, ctx), null);
});

test('summary : regle inconnue = refus, quelle que soit la preuve', () => {
  const r = validerEtape('summary', { ...FORM, payment_proof_path: 'u/x.jpg' }, { ...CTX, regleInconnue: true });
  assert.equal(r.champ, 'payment_proof_path');
});

test('summary : instruction a montant sans montant valide = refus', () => {
  const r = validerEtape(
    'summary',
    { ...FORM, amount: '', instruction_ussd_code: '*145*1*{MONTANT}*1234#' },
    CTX
  );
  assert.equal(r.champ, 'amount');
});

test('la confirmation n a pas de regle : elle ne bloque jamais', () => {
  assert.equal(validerEtape('confirmation', {}, CTX), null);
});

test('une etape inconnue ne bloque pas (garde-fou de non-regression)', () => {
  assert.equal(validerEtape('etape-inexistante', {}, CTX), null);
});

test('peutAllerA : le passe est ouvert, l avenir ne l est pas', () => {
  const autorise = peutAllerA(2, 2);
  assert.equal(autorise(0), true);
  assert.equal(autorise(1), true);
  assert.equal(autorise(2), true);
  assert.equal(autorise(3), false);
  assert.equal(autorise(6), false);
});

test('peutAllerA : une etape deja atteinte reste accessible', () => {
  // L'utilisateur a atteint l'etape 4 puis est revenu a l'etape 2.
  const autorise = peutAllerA(1, 3);
  assert.equal(autorise(3), true); // deja atteinte
  assert.equal(autorise(4), false); // jamais atteinte
});

test('changer de bookmaker invalide l operateur, la reference et la preuve', () => {
  const avant = { ...FORM, transaction_reference: 'DEP-1', payment_proof_path: 'u/p.jpg' };
  const apres = invaliderDependants(avant, 'bookmaker_id');
  assert.equal(apres.payment_provider_id, '');
  assert.equal(apres.transaction_reference, '');
  assert.equal(apres.payment_proof_path, '');
  // Les champs independants sont CONSERVES : pas de ressaisie inutile.
  assert.equal(apres.bookmaker_account_id, 'ACCT-001');
  assert.equal(apres.amount, '5000');
  assert.equal(apres.phone_number, '70000000');
});

test('changer d operateur invalide seulement la preuve', () => {
  const avant = { ...FORM, payment_proof_path: 'u/p.jpg' };
  const apres = invaliderDependants(avant, 'payment_provider_id');
  assert.equal(apres.payment_proof_path, '');
  assert.equal(apres.bookmaker_account_id, 'ACCT-001');
  assert.equal(apres.amount, '5000');
  assert.equal(apres.payment_provider_id, 'p-mixx');
});

test('un champ sans dependance ne modifie rien', () => {
  const avant = { ...FORM, payment_proof_path: 'u/p.jpg' };
  const apres = invaliderDependants(avant, 'amount');
  assert.deepEqual(apres, avant);
});
