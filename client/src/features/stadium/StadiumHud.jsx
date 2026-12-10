/**
 * StadiumHud — les repères du stade : en-tête et bandeau de confiance.
 *
 * ---------------------------------------------------------------------------
 * POURQUOI DES ÉLÉMENTS HTML ET PAS DE L'IMAGE
 * ---------------------------------------------------------------------------
 * La maquette de référence place le logo, le nom d'utilisateur et les trois
 * arguments dans le décor. Les incruster dans le PNG serait une faute :
 *   - illisible par un lecteur d'écran ;
 *   - flou dès que l'écran dépasse la résolution de l'image ;
 *   - impossible à traduire, à mettre à jour, ou à adapter à un vrai nom ;
 *   - le clic sur « notifications » ne pourrait pas exister.
 * Tout est donc ici en HTML et en SVG : net à n'importe quelle taille, lu par
 * les technologies d'assistance, et sans un octet d'image supplémentaire.
 *
 * ---------------------------------------------------------------------------
 * CE COMPOSANT NE FAIT AUCUN APPEL RÉSEAU
 * ---------------------------------------------------------------------------
 * Il reçoit un prénom et un compteur de notifications en propriétés. C'est
 * l'appelant qui décide d'où ils viennent — aujourd'hui rien, plus tard le
 * contexte d'authentification. Le HUD ne connaît ni Supabase ni l'API.
 */

import { Link } from 'react-router-dom';

/** Icônes dessinées ici : aucune dépendance, aucun paquet, aucun octet réseau. */
const ICONES = {
  utilisateur: (
    <>
      <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 20.25a7.5 7.5 0 0115 0" />
    </>
  ),
  cloche: (
    <path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.85 23.85 0 004.14-.87.75.75 0 00.47-.98 7.5 7.5 0 00-1.6-2.64.75.75 0 01-.16-.45V9.75a5.25 5.25 0 00-10.5 0v2.39a.75.75 0 01-.16.45 7.5 7.5 0 00-1.6 2.64.75.75 0 00.47.98 23.85 23.85 0 004.14.87m5.75 0a2.25 2.25 0 01-4.5 0m4.5 0h-4.5" />
  ),
};

function Icone({ nom, className = 'sd-hud-icone' }) {
  return (
    <svg className={className} fill="none" stroke="currentColor" strokeWidth="1.6" viewBox="0 0 24 24" aria-hidden="true">
      {ICONES[nom]}
    </svg>
  );
}

/** Initiales pour l'avatar : « Awa Traoré » -> « AT ». Jamais plus de 2 lettres. */
function initiales(nom) {
  if (!nom) return null;
  return nom
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((m) => m[0]?.toUpperCase() ?? '')
    .join('');
}

/**
 * @param {string}  [prenom]            Prénom à saluer. Absent : « Bonjour » seul.
 * @param {number}  [notifications]     Compteur affiché sur la cloche. 0 = pas de pastille.
 */
export default function StadiumHud({ prenom, notifications = 0 }) {
  return (
    <>
      {/* --- En-tête ------------------------------------------------------
          `pointer-events` est activé uniquement sur les éléments interactifs :
          le reste du bandeau laisse passer les clics vers la scène, sinon on
          ne pourrait plus choisir une plateforme située sous l'en-tête. */}
      <header className="sd-hud-tete">
        {/* Le logo n'est plus affiché en haut à gauche de la scène (demande du
            propriétaire) : il occupait le coin du décor et faisait doublon avec
            l'identité déjà présente au centre. Le lien reste dans le DOM pour
            les lecteurs d'écran, mais n'occupe plus aucune place visuelle —
            l'accès à l'accueil se fait par la barre du bas et la plateforme
            « Accueil ». */}
        <span className="sd-hud-marque sd-hud-marque--lecteur">
          <span className="sd-visuellement-cache">JASpay — Accueil</span>
        </span>

        <div className="sd-hud-compte">
          <button type="button" className="sd-hud-cloche" aria-label={
            notifications > 0 ? `${notifications} notification${notifications > 1 ? 's' : ''}` : 'Aucune notification'
          }>
            <Icone nom="cloche" />
            {notifications > 0 && <span className="sd-hud-pastille" aria-hidden="true">{notifications}</span>}
          </button>

          <Link to="/saved-numbers" className="sd-hud-utilisateur">
            <span className="sd-hud-avatar" aria-hidden="true">
              {initiales(prenom) ?? <Icone nom="utilisateur" className="sd-hud-avatar-glyphe" />}
            </span>
            <span className="sd-hud-salut">
              {prenom ? <>Bonjour, <strong>{prenom}</strong></> : 'Bonjour'}
            </span>
          </Link>
        </div>
      </header>

    </>
  );
}
