/**
 * BrandLogo — affiche le logo d'un bookmaker ou d'un opérateur Mobile Money.
 *
 * Les noms viennent de la base (`bookmakers.name`, `providers.name`) : la
 * correspondance se fait sur le texte, insensible à la casse et aux accents,
 * pour ne pas dépendre d'un identifiant technique précis.
 *
 * ---------------------------------------------------------------------------
 * DROITS SUR LES MARQUES
 * ---------------------------------------------------------------------------
 * Des fichiers de logos officiels existent bien dans
 * `assets/images/logos/bookmakers/` (1xBet, MelBet, 1Win). Mais aucun document
 * d'autorisation écrite de leurs propriétaires n'a été fourni pour leur
 * reproduction sur cette plateforme.
 *
 * Le drapeau `USE_OFFICIAL_LOGOS` ci-dessous commande l'affichage :
 *   - false (état actuel) : badge neutre, nom du bookmaker en texte, aucune
 *     image de marque n'est importée ni affichée. Les fichiers restent dans le
 *     dépôt, simplement inutilisés.
 *   - true                : affichage des logos officiels. À ne passer à true
 *     qu'après réception d'une autorisation écrite.
 *
 * Aucun dessin, aucune imitation, aucun faux logo n'est produit ici : le badge
 * neutre se contente d'écrire le nom.
 */

export const USE_OFFICIAL_LOGOS = false;

// Aucun logo n'est importé tant que USE_OFFICIAL_LOGOS vaut false.
//
// ATTENTION : `import.meta.glob(..., { eager: true })` est résolu à la
// COMPILATION, même placé derrière un ternaire. Le garder ici embarquait les
// logos officiels dans le bundle malgré le drapeau à false (vérifié : 1xbet et
// melbet présents dans dist/assets). Il est donc retiré.
//
// POUR ACTIVER LES LOGOS OFFICIELS (après autorisation écrite) :
//   1. passer USE_OFFICIAL_LOGOS à true ci-dessous ;
//   2. remplacer la ligne `const LOGOS = {};` par :
//        const LOGOS = import.meta.glob('../assets/images/logos/**/*.png', {
//          eager: true,
//          import: 'default',
//        });
//   3. rebuilder et vérifier que dist/assets contient bien les trois fichiers.
const LOGOS = {};

const find = (path) => (USE_OFFICIAL_LOGOS ? LOGOS[`../assets/images/logos/${path}`] || null : null);

const BRANDS = [
  // `plate` : couleur de la pastille de fond. Elle dépend de la couleur du
  // logo officiel — un logo bleu marine disparaît sur le fond noir, un logo
  // blanc disparaît sur une pastille blanche. Les logos ne sont pas retouchés.
  { match: ['1xbet', '1x bet'], path: 'bookmakers/1xbet/1xbet.png', alt: '1xBet', plate: 'light' },
  { match: ['melbet', 'mel bet'], path: 'bookmakers/melbet/melbet.png', alt: 'Melbet', plate: 'dark' },
  { match: ['1win', '1 win'], path: 'bookmakers/1win/1win.png', alt: '1win', plate: 'dark' },
  { match: ['mixx', 'yas'], path: 'providers/mixx-by-yas/mixx-by-yas.png', alt: 'Mixx by Yas', plate: 'dark' },
  { match: ['moov'], path: 'providers/moov-money/moov-money.png', alt: 'Moov Money', plate: 'light' },
  // Flooz reste sans logo : aucune image officielle n'a été fournie.
  { match: ['flooz'], path: 'providers/flooz/flooz.png', alt: 'Flooz', plate: 'light' },
];

const normalize = (s) =>
  (s || '')
    .toString()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

export function findBrand(name) {
  const n = normalize(name);
  if (!n) return null;
  const brand = BRANDS.find((b) => b.match.some((m) => n.includes(m)));
  if (!brand) return null;
  return { ...brand, src: USE_OFFICIAL_LOGOS ? find(brand.path) : null };
}

/**
 * Badge neutre : pastille aux couleurs du thème + nom en texte.
 * Aucune image, donc aucun droit de marque en jeu.
 */
function NeutralBadge({ label, className }) {
  return (
    <span
      className={`shrink-0 inline-flex items-center justify-center rounded-lg px-2 py-1.5 bg-white/10 border border-white/20 ${className}`}
    >
      <span className="text-xs font-semibold text-white/85 whitespace-nowrap">{label}</span>
    </span>
  );
}

export default function BrandLogo({
  name,
  className = 'h-6 w-auto',
  fallback = null,
  plate = true,
}) {
  const brand = findBrand(name);

  // Logos officiels désactivés : badge neutre portant le nom tel qu'il vient
  // de la base. Si la marque est inconnue, on retombe sur `fallback`.
  if (!USE_OFFICIAL_LOGOS) {
    if (!brand) return fallback;
    return <NeutralBadge label={brand.alt} className="h-9" />;
  }

  if (!brand || !brand.src) return fallback;

  const img = (
    <img
      src={brand.src}
      alt={brand.alt}
      className={`object-contain ${className}`}
      loading="lazy"
      decoding="async"
    />
  );

  if (!plate) return <span className="shrink-0">{img}</span>;

  // Les logos officiels ont des couleurs très variables : le 1xBet est bleu
  // marine (invisible sur le fond spatial noir), le 1win est blanc, le Mixx est
  // jaune. Une plaque claire commune garantit que chaque marque reste lisible,
  // sans retoucher les logos eux-mêmes.
  const plateClass =
    brand.plate === 'dark'
      ? 'bg-space-900/90 border border-white/15'
      : 'bg-white/95';

  return (
    <span
      className={`shrink-0 inline-flex items-center justify-center rounded-lg px-2 py-1.5 ${plateClass}`}
    >
      {img}
    </span>
  );
}
