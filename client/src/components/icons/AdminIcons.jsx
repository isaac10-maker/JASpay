/**
 * AdminIcons — jeu d'icônes de la navigation d'administration.
 *
 * POURQUOI CE FICHIER
 * -------------------
 * Les entrées de la barre latérale utilisaient des emoji ( « 📊 », « 👥 »,
 * « 💱 » … ). Un emoji n'est pas une icône : son dessin dépend de la police
 * système de l'appareil, donc du système d'exploitation et de sa version. Le
 * rendu variait d'un poste à l'autre, la graisse et l'alignement ne suivaient
 * pas la taille du texte, et le tracé ne s'accordait pas avec le reste de
 * l'interface.
 *
 * Ces icônes sont des SVG en ligne, tracés au trait, `currentColor` :
 *   - elles prennent la couleur du texte sans variante supplémentaire ;
 *   - elles s'alignent sur la ligne de base comme du texte ;
 *   - elles ne dépendent d'aucune bibliothèque externe, donc rien à installer
 *     et rien à charger sur le réseau ;
 *   - `aria-hidden` est posé à l'appel par le composant parent, puisque le
 *     libellé écrit est toujours présent à côté : une icône décorative ne doit
 *     pas être annoncée une seconde fois par un lecteur d'écran.
 *
 * Toutes suivent la même grille : viewBox 24, contour 1.75, extremites
 * arrondies, aucune icône pleine.
 */

const base = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.75,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': 'true',
  focusable: 'false',
};

const Svg = ({ children, className = 'w-5 h-5', ...rest }) => (
  <svg {...base} className={className} {...rest}>
    {children}
  </svg>
);

/** Tableau de bord : quatre blocs de répartition. */
export const IconDashboard = (p) => (
  <Svg {...p}>
    <rect x="3" y="3" width="7.5" height="7.5" rx="1.5" />
    <rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5" />
    <rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5" />
    <rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5" />
  </Svg>
);

/** Utilisateurs : une silhouette et une seconde en retrait. */
export const IconUsers = (p) => (
  <Svg {...p}>
    <path d="M16 19v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 17.5V19" />
    <circle cx="10" cy="8" r="3.2" />
    <path d="M20 19v-1.4a3.4 3.4 0 0 0-2.6-3.3" />
    <path d="M15.4 4.7a3.2 3.2 0 0 1 0 6.2" />
  </Svg>
);

/** Transactions : flèches croisées, échange. */
export const IconTransactions = (p) => (
  <Svg {...p}>
    <path d="M4 8.5h13" />
    <path d="M13.5 5 17 8.5 13.5 12" />
    <path d="M20 15.5H7" />
    <path d="M10.5 12 7 15.5 10.5 19" />
  </Svg>
);

/**
 * Agents et rôles : bouclier.
 * Le bouclier exprime la délégation de droits ; il n'est pas un cadenas, pour
 * ne pas laisser croire à un chiffrement.
 */
export const IconShield = (p) => (
  <Svg {...p}>
    <path d="M12 3.5 19 6v5.5c0 4.2-2.9 7.6-7 9-4.1-1.4-7-4.8-7-9V6l7-2.5Z" />
    <path d="m9.2 11.8 2 2 3.6-3.6" />
  </Svg>
);

/** Configuration : molette crantée. */
export const IconSettings = (p) => (
  <Svg {...p}>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2.8v2.4M12 18.8v2.4M4.5 12H2.1M21.9 12h-2.4M6.7 6.7 5 5M19 19l-1.7-1.7M17.3 6.7 19 5M5 19l1.7-1.7" />
  </Svg>
);

/** Annonces : porte-voix. */
export const IconMegaphone = (p) => (
  <Svg {...p}>
    <path d="M4 10v4a1.5 1.5 0 0 0 1.5 1.5H7l9 4.5V5.5l-9 4.5H5.5A1.5 1.5 0 0 0 4 10Z" />
    <path d="M19 9.2a3.5 3.5 0 0 1 0 5.6" />
    <path d="M7 15.5V20h2.5v-3.4" />
  </Svg>
);

/** Surveillance : loupe. */
export const IconSearch = (p) => (
  <Svg {...p}>
    <circle cx="10.8" cy="10.8" r="6.3" />
    <path d="m15.4 15.4 4.1 4.1" />
  </Svg>
);

/**
 * Correspondance libellé -> composant, pour que l'appelant n'ait jamais à
 * importer sept noms. La clé est le chemin de la route, stable, plutôt que le
 * libellé affiché, qui peut être retouché sans casser la table.
 */
export const ADMIN_ICONS = {
  '/admin': IconDashboard,
  '/admin/users': IconUsers,
  '/admin/transactions': IconTransactions,
  '/admin/agents': IconShield,
  '/admin/config': IconSettings,
  '/admin/announcements': IconMegaphone,
  '/admin/audit': IconSearch,
};

/** Repli : icône neutre si une route est ajoutée sans icône dédiée. */
export const IconFallback = IconDashboard;
