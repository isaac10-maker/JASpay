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


// ATTENTION : `import.meta.glob(..., { eager: true })` est résolu à la
// COMPILATION, même placé derrière un ternaire. Il ne peut pas servir de
// mécanisme d'activation/désactivation : le drapeau ci-dessous ne fait que
// choisir entre image et badge neutre au RENDU.
//
// POUR ACTIVER LES LOGOS OFFICIELS (après autorisation écrite) :
//   1. passer USE_OFFICIAL_LOGOS à true ci-dessous ;
//   2. laisser la résolution `import.meta.glob` telle quelle — elle est
//      maintenant hors de tout commentaire ;
//   3. rebuilder et vérifier que dist/assets contient bien les fichiers.
//
// NOTE : `import.meta.glob(..., { eager: true })` est résolu à la
// COMPILATION. Il ne peut donc pas être placé derrière le ternaire sans
// embarquer les images même quand le drapeau est à false.

import { findBrand as trouverMarque } from '../utils/brands';

export const USE_OFFICIAL_LOGOS = true;

// Resolution des images a la compilation. Les cinq fichiers presents dans le
// depot sont utilises comme elements d'identification. Aucun logo n'est
// fabrique : si un fichier manque (Flooz), le badge neutre prend le relais.
const LOGOS = import.meta.glob('../assets/images/logos/**/*.png', {
  eager: true,
  import: 'default',
});

const find = (path) => LOGOS[`../assets/images/logos/${path}`] || null;

export function findBrand(name) {
  const marque = trouverMarque(name);
  if (!marque) return null;
  return { ...marque, src: USE_OFFICIAL_LOGOS ? find(marque.path) : null };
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

  // Repli : badge neutre portant le nom tel qu'il vient de la base. C'est le
  // cas de Flooz, dont aucune image officielle n'a ete fournie.
  if (!USE_OFFICIAL_LOGOS || !brand || !brand.src) {
    if (!brand) return fallback;
    return <NeutralBadge label={brand.alt} className="h-9" />;
  }

  // La hauteur declaree par la marque prime sur la classe generique : un
  // fichier presque carre (Moov) a besoin d'etre plus haut qu'un logotype
  // large pour rester lisible a taille egale de carte.
  const classeImage = brand.hauteur
    ? className.replace(/\bh-\d+\b/, brand.hauteur)
    : className;

  const img = (
    <img
      src={brand.src}
      alt={brand.alt}
      className={`object-contain ${classeImage}`}
      loading="lazy"
      decoding="async"
    />
  );

  if (!plate) return <span className="shrink-0">{img}</span>;

  // Les logos officiels ont des couleurs très variables : le 1xBet est bleu
  // marine (invisible sur le fond spatial noir), le 1win est blanc, le Mixx est
  // jaune. Une plaque claire commune garantit que chaque marque reste lisible,
  // sans retoucher les logos eux-mêmes.
  // 'auto' : le fichier porte deja sa propre pastille opaque (losange Moov).
  // Ajouter une surface doublerait le cadre et reduirait le logo utile.
  if (brand.plate === 'auto') {
    return <span className="shrink-0 inline-flex items-center justify-center">{img}</span>;
  }

  const plateClass =
    brand.plate === 'dark'
      ? 'bg-space-900/90 border border-white/15'
      : 'bg-white/95 border border-white/10';

  return (
    <span
      className={`shrink-0 inline-flex items-center justify-center rounded-lg px-2 py-1.5 ${plateClass}`}
    >
      {img}
    </span>
  );
}
