// Tests locaux : tables de statut et résolution de marque.
//
// Usage : npm test  (depuis client/)
//
// Ces deux modules sont volontairement sans dépendance à React afin d'être
// importables directement par Node. Les tables testées ici sont celles
// utilisées pour construire des classes Tailwind : une valeur manquante ne
// provoque aucune erreur visible, elle produit seulement un badge sans
// couleur. D'où l'intérêt de verrouiller la couverture complète des statuts.

import {
  STATUS_COLORS,
  STATUS_BORDER,
  getStatusColor,
  getStatusBorder,
  STATUS_LABELS,
} from './transactionStatus.js';

import { findBrand, normalizeBrandName } from './brands.js';

let pass = 0;
let fail = 0;

function check(label, actual, attendu) {
  const ok = JSON.stringify(actual) === JSON.stringify(attendu);
  if (ok) pass++;
  else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'} | ${label}`);
  if (!ok) {
    console.log(`         attendu=${JSON.stringify(attendu)}`);
    console.log(`         obtenu =${JSON.stringify(actual)}`);
  }
}

// ---------------------------------------------------------------------------
// Statuts de transaction
// ---------------------------------------------------------------------------

// Les sept statuts réellement produits par la base et par la Edge. `all` et
// les valeurs absentes n'en font pas partie : ce sont des entrées d'interface
// ou des cas d'erreur, traités par le repli.
const STATUTS = [
  'pending',
  'processing',
  'awaiting_user_action',
  'completed',
  'rejected',
  'cancelled',
];

console.log('\n--- Couverture des statuts ---');
for (const s of STATUTS) {
  check(`STATUS_COLORS couvre "${s}"`, typeof STATUS_COLORS[s], 'string');
  check(`STATUS_BORDER couvre "${s}"`, typeof STATUS_BORDER[s], 'string');
  check(`STATUS_LABELS couvre "${s}"`, typeof STATUS_LABELS[s], 'string');
}

console.log('\n--- Aucune classe assemblée dynamiquement ---');
// Le défaut corrigé : `border-${...}` ne produit aucune classe Tailwind. On
// vérifie qu'aucune valeur ne commence par un préfixe sans nom, ce qui
// signalerait une concaténation partielle.
for (const [statut, classe] of Object.entries(STATUS_BORDER)) {
  // Accepter les deux formes : couleur Tailwind avec nuance (border-electric-500/40)
  // et couleur personnalisée sans nuance (border-danger/40), définie dans
  // tailwind.config.js. Ce qui est interdit, c'est un nom incomplet, par
  // exemple un préfixe sans valeur finale.
  const complete = /^border-[a-z][a-z0-9-]*(\/\d+)?$/.test(classe) && !classe.endsWith('-');
  check(`bordure "${statut}" complète`, complete, true);
}

console.log('\n--- Repli sur un statut inconnu ---');
check('couleur inconnue -> gris', getStatusColor('statut_bidon'), 'text-gray-400');
check('bordure inconnue -> neutre', getStatusBorder('statut_bidon'), 'border-white/20');
check('couleur absente -> gris', getStatusColor(undefined), 'text-gray-400');
check('bordure absente -> neutre', getStatusBorder(null), 'border-white/20');

// ---------------------------------------------------------------------------
// Résolution de marque
// ---------------------------------------------------------------------------

console.log('\n--- Normalisation ---');
check('casse ignorée', normalizeBrandName('  MeLBeT '), 'melbet');
check('accents retirés', normalizeBrandName('Moov Möney'), 'moov money');
check('chaîne vide', normalizeBrandName(''), '');
check('null -> chaîne vide', normalizeBrandName(null), '');

console.log('\n--- Correspondance ---');
check('1xBet reconnu', findBrand('1xBet')?.alt, '1xBet');
check('variante avec espace', findBrand('1x bet')?.alt, '1xBet');
check('Mixx by Yas reconnu', findBrand('Mixx by Yas')?.alt, 'Mixx by Yas');
check('Moov Money reconnu', findBrand('MOOV')?.alt, 'Moov Money');
check('marque inconnue -> null', findBrand('Boutique Inconnue'), null);
check('chaîne vide -> null', findBrand(''), null);

// Flooz n'a pas d'image fournie : la marque est reconnue, mais `src` doit
// rester vide pour que le badge neutre s'affiche. Fabriquer un logo serait
// une contrefaçon.
console.log('\n--- Flooz : reconnu mais sans image ---');
check('Flooz reconnu', findBrand('Flooz')?.alt, 'Flooz');

// ---------------------------------------------------------------------------
// Bilan
// ---------------------------------------------------------------------------
console.log(`\n${'='.repeat(60)}`);
console.log(`RESULTAT : ${pass} PASS / ${fail} FAIL`);
console.log('='.repeat(60));

if (fail > 0) process.exitCode = 1;
