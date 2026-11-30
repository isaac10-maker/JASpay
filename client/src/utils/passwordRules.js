/**
 * Règles de mot de passe JASpay (inscription et réinitialisation).
 *
 * IMPORTANT : ces règles doivent rester alignées avec le réglage de Supabase Auth
 * (Authentication > Sign In / Providers > Email) :
 *   - longueur minimale : 10
 *   - caractères requis : minuscules, majuscules, chiffres ET symboles
 * La vérification ici améliore l'expérience ; c'est Supabase qui fait respecter la règle côté serveur.
 *
 * La liste de symboles est volontairement un sous-ensemble de celle de Supabase,
 * afin qu'un mot de passe accepté ici ne soit jamais refusé par le serveur.
 */

export const PASSWORD_MIN_LENGTH = 10;

// Construit sans antislash dans le code source ; apostrophe, guillemet et accent grave via leurs codes.
export const PASSWORD_SYMBOLS =
  '!@#$%^&*()_+-=[]{};:|<>?,./~' + String.fromCharCode(39, 34, 96);

export const PASSWORD_RULES = [
  { id: 'length', label: `Au moins ${PASSWORD_MIN_LENGTH} caractères`, test: (p) => p.length >= PASSWORD_MIN_LENGTH },
  { id: 'lower', label: 'Une lettre minuscule', test: (p) => /[a-z]/.test(p) },
  { id: 'upper', label: 'Une lettre majuscule', test: (p) => /[A-Z]/.test(p) },
  { id: 'digit', label: 'Un chiffre', test: (p) => /[0-9]/.test(p) },
  {
    id: 'symbol',
    label: 'Un symbole (! @ # $ % & * ...)',
    test: (p) => Array.from(p).some((c) => PASSWORD_SYMBOLS.includes(c)),
  },
];

export function checkPassword(password) {
  const value = typeof password === 'string' ? password : '';
  const rules = PASSWORD_RULES.map((r) => ({ id: r.id, label: r.label, ok: r.test(value) }));
  return { rules, valid: rules.every((r) => r.ok) };
}

export const PASSWORD_RULES_MESSAGE =
  'Le mot de passe doit contenir au moins 10 caractères, avec une minuscule, une majuscule, un chiffre et un symbole.';
