/**
 * brands — résolution du logo et du nom affichable d'une marque.
 *
 * CE QUI EST EXTRAIT ICI, ET POURQUOI
 * -----------------------------------
 * BrandLogo.jsx mélangeait trois choses : la table des marques, la résolution
 * de l'image via `import.meta.glob` (qui n'existe qu'à travers Vite) et le
 * rendu JSX. Impossible de tester la correspondance des noms sans monter
 * React et sans passer par le bundler.
 *
 * Ce module garde uniquement la partie pure : normalisation et table. La
 * résolution de l'image reste dans le composant, qui seul connaît le contexte
 * de compilation. Le test peut donc vérifier la reconnaissance des marques
 * sans navigateur.
 *
 * RAPPEL SUR LES LOGOS : Flooz n'a aucune image fournie. La marque est
 * reconnue (pour l'affichage du nom), mais aucun logo n'est fabriqué.
 */

export const MARQUES = [
  { match: ['1xbet', '1x bet'], path: 'bookmakers/1xbet/1xbet.png', alt: '1xBet' },
  { match: ['melbet', 'mel bet'], path: 'bookmakers/melbet/melbet.png', alt: 'Melbet' },
  { match: ['1win', '1 win'], path: 'bookmakers/1win/1win.png', alt: '1win' },
  { match: ['mixx', 'yas'], path: 'providers/mixx-by-yas/mixx-by-yas.png', alt: 'Mixx by Yas' },
  { match: ['moov'], path: 'providers/moov-money/moov-money.png', alt: 'Moov Money' },
  { match: ['flooz'], path: 'providers/flooz/flooz.png', alt: 'Flooz' },
];

/** Minuscules, sans accents, sans espaces superflus. */
export const normalizeBrandName = (s) =>
  (s || '')
    .toString()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

/**
 * Retourne l'entrée de marque correspondante, ou null.
 * `src` n'est pas renseigné ici : c'est le composant qui résout l'image.
 */
export function findBrand(name) {
  const n = normalizeBrandName(name);
  if (!n) return null;
  const marque = MARQUES.find((m) => m.match.some((cle) => n.includes(cle)));
  if (!marque) return null;
  return { ...marque };
}
