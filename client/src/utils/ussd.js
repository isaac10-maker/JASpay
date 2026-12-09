/**
 * Résolution des gabarits USSD.
 *
 * Les gabarits stockés dans `payment_instructions.ussd_code` peuvent contenir
 * un emplacement `{MONTANT}` que l'on remplace par la somme réelle de
 * l'opération. Deux règles non négociables :
 *
 *  1. Le littéral `MONTANT` ne doit JAMAIS atteindre l'écran ni le composeur.
 *     Un utilisateur qui compose `*145*1*MONTANT*...` envoie la chaîne
 *     « MONTANT » à l'opérateur : l'opération échoue, et il croit que la
 *     plateforme est cassée.
 *
 *  2. On n'ajoute ni ne retire aucun `*` ni `#`. Les seules caractères qui
 *     changent sont ceux de l'emplacement. Une syntaxe reconstruite de
 *     mémoire casse le parcours ; on ne fait que substituer.
 *
 * Le montant est écrit en chiffres bruts, sans séparateur de milliers ni
 * décimale : c'est ce que les composeurs USSD attendent. L'affichage lisible
 * (« 5 000 XOF ») est une autre chaîne, produite séparément.
 */

export const MARQUEUR_MONTANT = '{MONTANT}';

/**
 * Vrai si le gabarit attend un montant.
 * @param {string} gabarit
 * @returns {boolean}
 */
export function attendUnMontant(gabarit) {
  return typeof gabarit === 'string' && gabarit.includes(MARQUEUR_MONTANT);
}

/**
 * Convertit une saisie utilisateur en entier de francs CFA.
 * Retourne `null` si la saisie n'est pas un montant positif exploitable.
 * @param {string|number} saisie
 * @returns {number|null}
 */
export function montantEnFrancs(saisie) {
  if (saisie === null || saisie === undefined || saisie === '') return null;
  const brut = typeof saisie === 'number' ? String(saisie) : String(saisie).trim();
  // On tolère les espaces de saisie (5 000) et la virgule décimale, mais on
  // refuse tout le reste : rien d'autre ne doit entrer dans un code USSD.
  const nettoye = brut.replace(/[\s\u00a0]/g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,2})?$/.test(nettoye)) return null;
  const valeur = Math.round(Number(nettoye));
  return valeur > 0 ? valeur : null;
}

/**
 * Remplace `{MONTANT}` par le montant réel.
 *
 * @param {string} gabarit  code tel qu'il est stocké en base
 * @param {string|number} montant  montant saisi par l'utilisateur
 * @returns {{code: string|null, montant: number|null, raison: string|null}}
 *   `code` vaut `null` quand la substitution est impossible : l'appelant doit
 *   alors afficher une explication plutôt qu'un code faux.
 */
export function resoudreMontant(gabarit, montant) {
  if (typeof gabarit !== 'string' || gabarit.trim() === '') {
    return { code: null, montant: null, raison: 'aucune_instruction' };
  }

  // Gabarit figé : rien à substituer, on le rend tel quel. C'est un cas
  // légitime (opérateur dont le code ne dépend pas de la somme).
  if (!attendUnMontant(gabarit)) {
    return { code: gabarit, montant: null, raison: null };
  }

  const valeur = montantEnFrancs(montant);
  if (valeur === null) {
    return { code: null, montant: null, raison: 'montant_invalide' };
  }

  // `split`/`join` plutôt que `replace` : remplace TOUTES les occurrences et
  // n'interprète pas les `$` d'un éventuel voisin.
  return {
    code: gabarit.split(MARQUEUR_MONTANT).join(String(valeur)),
    montant: valeur,
    raison: null,
  };
}

/**
 * Garde-fou : aucun code affichable ne doit contenir le littéral `MONTANT`.
 * @param {string} code
 * @returns {boolean}
 */
export function codeSansLitteral(code) {
  return typeof code === 'string' && !/MONTANT/.test(code);
}

/**
 * Affichage lisible d'un montant en francs CFA.
 * @param {number|null} valeur
 * @returns {string}
 */
export function formaterMontant(valeur) {
  if (valeur === null || valeur === undefined || Number.isNaN(Number(valeur))) return '';
  return `${Number(valeur).toLocaleString('fr-FR')} XOF`;
}
