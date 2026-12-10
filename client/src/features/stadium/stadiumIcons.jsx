/**
 * StadiumIcônes — LE système d'icônes de JASpay, un seul style.
 *
 * ===========================================================================
 * RÈGLE UNIQUE, APPLIQUÉE À TOUS LES PICTOGRAMMES
 * ===========================================================================
 *   - grille 24 × 24, zone utile 20 × 20 (2 px de respiration de chaque côté) ;
 *   - trait `stroke` de 1.7, jamais de remplissage ;
 *   - bouts et jonctions arrondis (`round`) ;
 *   - aucune couleur en dur : tout passe par `currentColor`, donc une icône est
 *     blanche dans un onglet au repos et vert néon quand l'onglet est actif.
 *
 * ---------------------------------------------------------------------------
 * POURQUOI PAS UNE BIBLIOTHÈQUE TIERCE
 * ---------------------------------------------------------------------------
 * Mélanger deux bibliothèques, c'est deux grilles, deux épaisseurs de trait et
 * deux façons d'arrondir : à l'écran, ça se voit immédiatement. Les dix
 * pictogrammes ci-dessous sont donc dessinés ici, sur la MÊME grille. Ils
 * s'alignent optiquement les uns avec les autres, quel que soit l'écran.
 *
 * Ce fichier remplace les anciennes icônes 3D en image : la direction
 * artistique validée est un trait fin et contemporain, pas un objet coloré.
 */

const TRAIT = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.7,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
};

/** Les tracés, un par pictogramme. Aucun n'a de couleur propre. */
const TRACES = {
  /* Accueil — maison */
  home: (
    <>
      <path d="M3.6 10.6 12 3.8l8.4 6.8" />
      <path d="M5.9 9.8V20h12.2V9.8" />
      <path d="M10.1 20v-4.6h3.8V20" />
    </>
  ),

  /* Dépôt — portefeuille */
  wallet: (
    <>
      <rect x="3.2" y="6.4" width="17.6" height="13.4" rx="2.6" />
      <path d="M3.2 11.1h17.6" />
      <path d="M16.2 15.2h2.2" />
      <path d="M6.4 6.4V5.2A1.8 1.8 0 0 1 8.2 3.4h7" />
    </>
  ),

  /* Transactions — historique (horloge à remontée) */
  history: (
    <>
      <path d="M3.6 12a8.4 8.4 0 1 0 2.7-6.2" />
      <path d="M3.4 4.6v4.2h4.2" />
      <path d="M12 7.8V12l3 1.8" />
    </>
  ),

  /* Retrait — flèche vers le haut */
  upload: (
    <>
      <path d="M12 20V4.6" />
      <path d="M6.2 10.2 12 4.4l5.8 5.8" />
    </>
  ),

  /* Mon compte — silhouette tête + épaules */
  user: (
    <>
      <circle cx="12" cy="8.1" r="3.7" />
      <path d="M4.6 20.2a7.4 7.4 0 0 1 14.8 0" />
    </>
  ),

  /* Don / main tendue */
  handshake: (
    <>
      <path d="M6.2 11.4 9.8 8l2.2 2.2 2.2-2.2 3.6 3.4" />
      <path d="M3.4 9.6h2.6v6.2H3.4z" />
      <path d="M18 9.6h2.6v6.2H18z" />
      <path d="M9.8 8v7.6M14.2 8v7.6" />
      <path d="M9.8 15.6h4.4" />
    </>
  ),

  /* Sécurité — bouclier coché */
  shield: (
    <>
      <path d="M12 3.4 5 6v6.1c0 4 2.9 7.1 7 8.5 4.1-1.4 7-4.5 7-8.5V6z" />
      <path d="m9.1 11.8 2.1 2.2 3.9-4.2" />
    </>
  ),

  /* Support — casque */
  headset: (
    <>
      <path d="M4.4 14.4v-2.2a7.6 7.6 0 0 1 15.2 0v2.2" />
      <rect x="2.8" y="13.4" width="3.8" height="6" rx="1.6" />
      <rect x="17.4" y="13.4" width="3.8" height="6" rx="1.6" />
      <path d="M18.6 19.4a3.4 3.4 0 0 1-3.2 2.2h-2.2" />
    </>
  ),

  /* Administration — réglages (trois curseurs).
     Un engrenage à huit dents devient une roue de soleil illisible à 15 px ;
     trois curseurs restent nets à toutes les tailles et disent la même chose. */
  gear: (
    <>
      <path d="M3.4 7.2h4.2M12.2 7.2h8.4M3.4 12h8.4M16.4 12h4.2M3.4 16.8h2.6M10.6 16.8h10" />
      <circle cx="9.9" cy="7.2" r="2.3" />
      <circle cx="14.1" cy="12" r="2.3" />
      <circle cx="8.3" cy="16.8" r="2.3" />
    </>
  ),

  /* Notifications — cloche */
  bell: (
    <>
      <path d="M18 9.4a6 6 0 0 0-12 0c0 4.3-1.7 5.6-1.7 5.6h15.4S18 13.7 18 9.4z" />
      <path d="M13.7 18.2a2 2 0 0 1-3.4 0" />
    </>
  ),

  /* Mes numéros — carnet */
  notebook: (
    <>
      <rect x="5.4" y="3.4" width="13.2" height="17.2" rx="2.2" />
      <path d="M9.4 3.4v17.2" />
      <path d="M12.6 8.4h3.6M12.6 12h3.6" />
    </>
  ),
};

/**
 * Une icône du système.
 *
 * @param {string} nom        clé de TRACES ('home', 'wallet', …)
 * @param {number} [taille]   côté en pixels ; par défaut elle suit la police
 * @param {string} [className]
 * @param {string} [titre]    si fourni, l'icône devient informative (sinon elle
 *                            est décorative et masquée aux lecteurs d'écran)
 */
export function Icone({ nom, taille, className = 'sd-icone', titre }) {
  const trace = TRACES[nom];
  if (!trace) return null;
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      width={taille || undefined}
      height={taille || undefined}
      role={titre ? 'img' : undefined}
      aria-hidden={titre ? undefined : 'true'}
      focusable="false"
      {...TRAIT}
    >
      {titre ? <title>{titre}</title> : null}
      {trace}
    </svg>
  );
}

/** Table nom → tracé, pour les cas où l'on a besoin du contenu brut. */
export const ICONES = TRACES;

/** Noms disponibles — utile aux tests et à la documentation. */
export const NOMS_ICONES = Object.keys(TRACES);

/**
 * Correspondance destination → pictogramme, une seule source de vérité pour
 * la scène, la barre du stade et les pages réelles.
 */
export const ICONE_DESTINATION = {
  accueil: 'home',
  depot: 'wallet',
  transactions: 'history',
  retrait: 'upload',
  compte: 'user',
};

export default Icone;
