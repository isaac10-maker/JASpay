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

// `hauteur` : classe Tailwind appliquee a l'image, quand la forme du fichier
// l'impose. Le losange Moov Money est presque carre (420x384) : a la hauteur
// commune de 28 px, il devient une vignette illisible. Les logos tres larges
// (1xBet 420x119) gardent la hauteur par defaut.
//
// `plate` : couleur de la surface derriere le logo.
//
// Elle n'est pas decorative. Elle est deduite de la composition REELLE de
// chaque fichier, mesuree sur les canaux alpha et les couleurs dominantes :
//
//   - 'light' (surface claire) : le logo contient des aplats sombres ou bleu
//     marine. 1xBet a un « 1X » bleu marine qui disparait sur le fond nuit.
//   - 'dark'  (surface sombre) : le logo est clair ou blanc. 1win est
//     entierement blanc ; le poser sur une plaque blanche effacerait le mot.
//   - 'auto'  : le logo porte sa propre pastille opaque (Moov Money a un
//     losange orange plein). Aucune surface n'est ajoutee : elle creerait un
//     cadre inutile autour d'un bloc deja opaque.
//
// Aucune image n'est retouchee, aucun filtre n'est applique : seule la
// surface d'accueil change.
export const MARQUES = [
  { match: ['1xbet', '1x bet'], path: 'bookmakers/1xbet/1xbet.png', alt: '1xBet', plate: 'light' },
  { match: ['melbet', 'mel bet'], path: 'bookmakers/melbet/melbet.png', alt: 'MelBet', plate: 'dark' },
  { match: ['1win', '1 win'], path: 'bookmakers/1win/1win.png', alt: '1Win', plate: 'dark' },
  { match: ['mixx', 'yas'], path: 'providers/mixx-by-yas/mixx-by-yas.png', alt: 'Mixx by Yas', plate: 'dark', hauteur: 'h-8' },
  { match: ['moov'], path: 'providers/moov-money/moov-money.png', alt: 'Moov Money', plate: 'auto', hauteur: 'h-12' },
  { match: ['flooz'], path: 'providers/flooz/flooz.png', alt: 'Flooz', plate: 'light' },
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
