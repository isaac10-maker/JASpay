import test from 'node:test';
import assert from 'node:assert/strict';

import {
  MARQUEUR_MONTANT,
  attendUnMontant,
  codeSansLitteral,
  formaterMontant,
  montantEnFrancs,
  resoudreMontant,
} from './ussd.js';

// Les gabarits ci-dessous sont volontairement ANONYMISÉS : on remplace les
// numéros marchands par des chiffres factices. Ce qui est testé ici, c'est la
// mécanique de substitution et la conservation des `*` et `#`, pas une
// syntaxe opérateur réelle.

test('attendUnMontant detecte l emplacement', () => {
  assert.equal(attendUnMontant('*145*1*{MONTANT}*1234#'), true);
  assert.equal(attendUnMontant('*155*2*2*1234*5678*{MONTANT}#'), true);
  assert.equal(attendUnMontant('*155*2*2*1234#'), false);
  assert.equal(attendUnMontant(null), false);
  assert.equal(attendUnMontant(undefined), false);
  assert.equal(attendUnMontant(42), false);
});

test('le marqueur est bien celui attendu', () => {
  assert.equal(MARQUEUR_MONTANT, '{MONTANT}');
});

test('remplace le montant en chiffres bruts, sans separateur', () => {
  const r = resoudreMontant('*145*1*{MONTANT}*1234#', '5000');
  assert.equal(r.code, '*145*1*5000*1234#');
  assert.equal(r.montant, 5000);
  assert.equal(r.raison, null);
});

test('les separateurs de saisie sont tolerés mais n entrent pas dans le code', () => {
  assert.equal(resoudreMontant('*145*1*{MONTANT}#', '5 000').code, '*145*1*5000#');
  assert.equal(resoudreMontant('*145*1*{MONTANT}#', '5\u00a0000').code, '*145*1*5000#');
  assert.equal(resoudreMontant('*145*1*{MONTANT}#', 2500).code, '*145*1*2500#');
  assert.equal(resoudreMontant('*145*1*{MONTANT}#', '2500').code, '*145*1*2500#');
});

test('aucun caractere * ou # n est ajoute ni retire', () => {
  const gabarit = '*155*2*2*1234*5678*{MONTANT}#';
  const code = resoudreMontant(gabarit, 10000).code;
  assert.equal(code, '*155*2*2*1234*5678*10000#');
  // Meme nombre d'etoiles et de dieses qu'au depart.
  const compter = (c, ch) => c.split(ch).length - 1;
  assert.equal(compter(code, '*'), compter(gabarit, '*'));
  assert.equal(compter(code, '#'), compter(gabarit, '#'));
});

test('le litteral MONTANT n apparait jamais dans le code produit', () => {
  const codes = [
    resoudreMontant('*145*1*{MONTANT}*1234#', 5000).code,
    resoudreMontant('*155*2*{MONTANT}#', 750).code,
    resoudreMontant('*145*1*{MONTANT}*{MONTANT}#', 1000).code,
  ];
  for (const c of codes) {
    assert.equal(codeSansLitteral(c), true, `code inattendu : ${c}`);
    assert.equal(/MONTANT/.test(c), false);
  }
  // Et le garde-fou detecte bien un code fautif.
  assert.equal(codeSansLitteral('*145*1*MONTANT*1234#'), false);
});

test('toutes les occurrences sont remplacees', () => {
  assert.equal(
    resoudreMontant('*145*1*{MONTANT}*{MONTANT}#', '2000').code,
    '*145*1*2000*2000#'
  );
});

test('un gabarit sans emplacement est rendu tel quel', () => {
  const r = resoudreMontant('*155*2*2*1234#', null);
  assert.equal(r.code, '*155*2*2*1234#');
  assert.equal(r.montant, null);
  assert.equal(r.raison, null);
});

test('un gabarit sans emplacement ignore un montant fourni', () => {
  const r = resoudreMontant('*155*2*2*1234#', 9000);
  assert.equal(r.code, '*155*2*2*1234#');
  assert.equal(r.montant, null);
});

test('montant absent ou invalide : pas de code, une raison explicite', () => {
  for (const [saisie, raison] of [
    ['', 'montant_invalide'],
    [null, 'montant_invalide'],
    [undefined, 'montant_invalide'],
    ['abc', 'montant_invalide'],
    ['5000e3', 'montant_invalide'],
    ['-500', 'montant_invalide'],
    ['0', 'montant_invalide'],
    ['5,5,5', 'montant_invalide'],
    ['1e9', 'montant_invalide'],
  ]) {
    const r = resoudreMontant('*145*1*{MONTANT}#', saisie);
    assert.equal(r.code, null, `saisie=${String(saisie)}`);
    assert.equal(r.raison, raison, `saisie=${String(saisie)}`);
  }
});

test('gabarit vide ou non textuel', () => {
  for (const g of ['', '   ', null, undefined, 0, {}]) {
    const r = resoudreMontant(g, 5000);
    assert.equal(r.code, null);
    assert.equal(r.raison, 'aucune_instruction');
  }
});

test('montantEnFrancs arrondit et refuse le non positif', () => {
  assert.equal(montantEnFrancs('5000'), 5000);
  assert.equal(montantEnFrancs('5 000'), 5000);
  assert.equal(montantEnFrancs('5000,4'), 5000);
  assert.equal(montantEnFrancs('5000,6'), 5001);
  assert.equal(montantEnFrancs('0'), null);
  assert.equal(montantEnFrancs('-1'), null);
  assert.equal(montantEnFrancs('12abc'), null);
});

test('formaterMontant produit un libelle lisible', () => {
  assert.equal(formaterMontant(5000).replace(/\u202f|\u00a0/g, ' '), '5 000 XOF');
  assert.equal(formaterMontant(null), '');
  assert.equal(formaterMontant(undefined), '');
  assert.equal(formaterMontant('abc'), '');
});
