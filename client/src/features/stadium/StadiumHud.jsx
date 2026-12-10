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

/**
 * @param {string}  [prenom]            Prénom à saluer. Absent : « Bonjour » seul.
 * @param {number}  [notifications]     Compteur affiché sur la cloche. 0 = pas de pastille.
 */
export default function StadiumHud({ prenom }) {
  return (
    <>
      {/* --- En-tête ------------------------------------------------------
          `pointer-events` est activé uniquement sur les éléments interactifs :
          le reste du bandeau laisse passer les clics vers la scène, sinon on
          ne pourrait plus choisir une plateforme située sous l'en-tête. */}
      <header className="sd-hud-tete">
        {/* Le logo et la mention « Stadium Experience » ne sont plus affichés en
            haut à gauche de la scène : le propriétaire ne les veut pas dans le
            décor. Le lien vers l'accueil reste accessible autrement (la
            plateforme « Accueil » et la barre du bas), et les lecteurs d'écran
            gardent l'information. */}
        <span className="sd-hud-marque sd-hud-marque--lecteur">
          <span className="sd-visuellement-cache">JASpay — Accueil</span>
        </span>

        {/* Le bandeau du haut est désormais la BARRE D'ONGLETS (voir
            StadiumNavigation) : le bloc « Bonjour » et la cloche y feraient
            doublon. Le salut reste ANNONCÉ aux lecteurs d'écran, jamais perdu. */}
        {prenom && (
          <span className="sd-hud-marque sd-hud-marque--lecteur">
            <span className="sd-visuellement-cache">Bonjour, {prenom}</span>
          </span>
        )}
      </header>

    </>
  );
}
