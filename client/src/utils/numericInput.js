/**
 * Saisie numérique contrôlée.
 *
 * Pourquoi ce module existe : les champs de montant étaient en
 * `type="number"`. Ce type HTML accepte la notation scientifique — donc les
 * lettres `e` et `E` — ainsi que `+` et `-`. Un utilisateur qui tapait
 * « 5000e » obtenait la valeur `5000e`, vide côté navigateur, et un message
 * d'erreur incompréhensible. Pire, selon le navigateur, la valeur remontée
 * au JS pouvait être `''` alors que le champ affichait du texte.
 *
 * La correction : `type="text"` + `inputMode="numeric"` (clavier numérique
 * sur mobile) + filtrage strict à la saisie ET au collage. On ne se repose
 * pas sur le navigateur : la valeur est nettoyée par notre propre fonction,
 * et l'Edge Function revalide de son côté (voir `montantValide`).
 */

/**
 * Nettoie une saisie de montant en francs CFA.
 *
 * Conservé : les chiffres, et au plus un séparateur décimal (`.`) ou une
 * virgule, convertie en point. Tout le reste — `e`, `E`, `+`, `-`, lettres,
 * espaces d'un collage, symboles — est supprimé.
 *
 * @param {string} brut valeur brute de l'événement
 * @param {{decimales?: boolean}} options `decimales: false` pour un entier
 *   strict (ordre d'affichage, nombre d'étapes). Défaut : `true`.
 * @returns {string} valeur nettoyée, prête à être stockée dans l'état
 */
export function nettoyerSaisieNumerique(brut, { decimales = true } = {}) {
  if (brut === null || brut === undefined) return '';
  let s = String(brut);

  // Les separateurs de milliers des claviers / collages (espace insecable,
  // espace fine, espace simple) sont retires AVANT le filtrage : sinon une
  // saisie « 5 000 » deviendrait « 5000 » par chance, mais « 5 000,50 »
  // donnerait un resultat different selon l'ordre des operations.
  s = s.replace(/[\s\u00a0\u202f]/g, '');

  if (!decimales) {
    return s.replace(/[^0-9]/g, '');
  }

  s = s.replace(/,/g, '.');
  // On garde le premier point, on jette les suivants.
  const morceaux = s.split('.');
  const entier = (morceaux[0] || '').replace(/[^0-9]/g, '');
  const decimal = (morceaux[1] || '').replace(/[^0-9]/g, '');
  const aUnPoint = morceaux.length > 1;

  if (!aUnPoint) return entier;
  return `${entier}.${decimal}`;
}

/**
 * Vrai si la valeur nettoyée est vide, ou un nombre positif exploitable.
 * Sert à bloquer la validation côté formulaire.
 *
 * @param {string} valeur
 * @param {{min?: number, max?: number}} bornes
 * @returns {boolean}
 */
export function montantValide(valeur, { min = null, max = null } = {}) {
  const s = String(valeur ?? '').trim();
  if (s === '') return false;
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return false;
  const n = Number(s);
  if (!Number.isFinite(n) || n <= 0) return false;
  if (min !== null && n < min) return false;
  if (max !== null && n > max) return false;
  return true;
}

/**
 * Intercepte les touches qui ne doivent pas entrer dans un champ numérique.
 * À brancher sur `onKeyDown` : `e`, `E`, `+`, `-` sont refusés au clavier,
 * ce qui couvre le cas où l'utilisateur tape la lettre sans coller.
 * Les raccourcis système (Ctrl/Cmd, Alt) restent intacts pour ne pas casser
 * le copier-coller ni l'annulation.
 *
 * @param {KeyboardEvent} evenement
 * @param {{decimales?: boolean}} options
 */
export function bloquerTouchesNumeriques(evenement, { decimales = true } = {}) {
  // Raccourcis : on ne touche a rien.
  if (evenement.ctrlKey || evenement.metaKey || evenement.altKey) return;
  // Touches de navigation et d'edition.
  const autorisees = [
    'Backspace', 'Delete', 'Tab', 'Enter', 'Escape', 'ArrowLeft', 'ArrowRight',
    'ArrowUp', 'ArrowDown', 'Home', 'End',
  ];
  if (autorisees.includes(evenement.key)) return;
  // Caracteres autorises : chiffres, et le point / la virgule si decimales.
  const motif = decimales ? /^[0-9.,]$/ : /^[0-9]$/;
  if (motif.test(evenement.key)) return;
  // Tout le reste est bloque, y compris `e`, `E`, `+`, `-`.
  evenement.preventDefault();
}
