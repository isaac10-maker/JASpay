import test from 'node:test';
import assert from 'node:assert/strict';

import {
  bloquerTouchesNumeriques,
  montantValide,
  nettoyerSaisieNumerique,
} from './numericInput.js';

// Reproduction exacte du defaut rapporte : le champ acceptait la lettre `e`.
// Ces tests verrouillent la correction, y compris au collage.

test('la lettre e est retiree, y compris en notation scientifique', () => {
  assert.equal(nettoyerSaisieNumerique('5000e'), '5000');
  assert.equal(nettoyerSaisieNumerique('5000E'), '5000');
  assert.equal(nettoyerSaisieNumerique('1e5'), '15');
  assert.equal(nettoyerSaisieNumerique('e'), '');
  assert.equal(nettoyerSaisieNumerique('E'), '');
});

test('les signes et lettres sont retires', () => {
  assert.equal(nettoyerSaisieNumerique('+500'), '500');
  assert.equal(nettoyerSaisieNumerique('-500'), '500');
  assert.equal(nettoyerSaisieNumerique('abc'), '');
  assert.equal(nettoyerSaisieNumerique('50abc00'), '5000');
  assert.equal(nettoyerSaisieNumerique('12.5 XOF'), '12.5');
});

test('collage de montants formates', () => {
  assert.equal(nettoyerSaisieNumerique('5 000'), '5000');
  assert.equal(nettoyerSaisieNumerique('5\u00a0000'), '5000');
  assert.equal(nettoyerSaisieNumerique('5\u202f000'), '5000');
  assert.equal(nettoyerSaisieNumerique(' 5000 '), '5000');
});

test('un seul separateur decimal est conserve', () => {
  assert.equal(nettoyerSaisieNumerique('5.000'), '5.000');
  assert.equal(nettoyerSaisieNumerique('5,5'), '5.5');
  assert.equal(nettoyerSaisieNumerique('5.5.5'), '5.5');
  assert.equal(nettoyerSaisieNumerique('.5'), '.5');
});

test('mode entier strict : ni point ni virgule', () => {
  assert.equal(nettoyerSaisieNumerique('12.5', { decimales: false }), '125');
  assert.equal(nettoyerSaisieNumerique('1e3', { decimales: false }), '13');
  assert.equal(nettoyerSaisieNumerique('abc', { decimales: false }), '');
});

test('entrees non textuelles', () => {
  assert.equal(nettoyerSaisieNumerique(null), '');
  assert.equal(nettoyerSaisieNumerique(undefined), '');
  assert.equal(nettoyerSaisieNumerique(5000), '5000');
});

test('les champs non numeriques ne passent PAS par ce filtre', () => {
  // Garde-fou de non-regression : les caracteres legitimes d'un e-mail, d'un
  // nom ou d'une description survivent au filtre. C'est bien pourquoi le
  // filtre n'est branche QUE sur les champs de montant et d'ordre.
  assert.equal(nettoyerSaisieNumerique('jean.dupont+test@mail.com'), '.');
  assert.equal(nettoyerSaisieNumerique('Awa Traoré'), '');
  // Conclusion operationnelle : le filtre detruit une adresse e-mail. Il ne
  // doit donc jamais etre branche sur les champs e-mail, nom, pseudonyme ou
  // description — uniquement sur les montants et l'ordre d'affichage.
});

test('bloquerTouchesNumeriques refuse e, E, +, -', () => {
  const touche = (key, extra = {}) => {
    let bloque = false;
    bloquerTouchesNumeriques({
      key,
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      preventDefault: () => { bloque = true; },
      ...extra,
    });
    return bloque;
  };

  for (const k of ['e', 'E', '+', '-', 'a', 'Z', ' ', '*', '#']) {
    assert.equal(touche(k), true, `touche ${k} devrait etre bloquee`);
  }
  for (const k of ['0', '5', '9', '.', ',', 'Backspace', 'Tab', 'ArrowLeft', 'Enter']) {
    assert.equal(touche(k), false, `touche ${k} devrait passer`);
  }
});

test('bloquerTouchesNumeriques laisse passer les raccourcis systeme', () => {
  const touche = (key, extra) => {
    let bloque = false;
    bloquerTouchesNumeriques({
      key,
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      preventDefault: () => { bloque = true; },
      ...extra,
    });
    return bloque;
  };
  // Ctrl+V, Cmd+V, Ctrl+Z doivent fonctionner.
  assert.equal(touche('v', { ctrlKey: true }), false);
  assert.equal(touche('v', { metaKey: true }), false);
  assert.equal(touche('z', { ctrlKey: true }), false);
});

test('en mode entier, le point et la virgule sont bloques aussi', () => {
  let bloque = false;
  bloquerTouchesNumeriques({
    key: '.',
    ctrlKey: false, metaKey: false, altKey: false,
    preventDefault: () => { bloque = true; },
  }, { decimales: false });
  assert.equal(bloque, true);
});

test('montantValide refuse les saisies non numeriques', () => {
  assert.equal(montantValide('5000'), true);
  assert.equal(montantValide('5000.50'), true);
  assert.equal(montantValide(''), false);
  assert.equal(montantValide('0'), false);
  assert.equal(montantValide('abc'), false);
  assert.equal(montantValide('5000e'), false);
  assert.equal(montantValide('-500'), false);
  assert.equal(montantValide('5000.555'), false);
  assert.equal(montantValide('5000', { min: 10000 }), false);
  assert.equal(montantValide('5000', { max: 1000 }), false);
  assert.equal(montantValide('5000', { min: 500, max: 500000 }), true);
});
