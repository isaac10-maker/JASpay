/**
 * StadiumBandeaux — les deux repères du bas de terrain.
 *
 * ===========================================================================
 * POURQUOI ILS SONT EN HTML ALORS QU'ILS ÉTAIENT PEINTS
 * ===========================================================================
 * Dans les versions précédentes, ces deux cartes (« Sécurisé & Fiable » et
 * « Besoin d'aide ? ») étaient INCRUSTÉES dans le décor. Deux défauts :
 *   - elles ne suivaient pas la taille de l'écran (texte gravé dans l'image,
 *     illisible sur un portable et énorme sur un grand écran) ;
 *   - elles ne pouvaient rien déclencher : le bouton WhatsApp de la maquette
 *     était un dessin, pas un bouton.
 *
 * Le décor a donc été nettoyé de ces deux cartes, et elles sont rendues ici :
 * nettes à toutes les résolutions, traduisibles, et le bouton d'aide OUVRE
 * vraiment la conversation de support.
 *
 * ===========================================================================
 * CE QU'ILS NE FONT PAS
 * ===========================================================================
 * Aucun appel réseau, aucune donnée utilisateur. Le numéro de support est une
 * constante d'affichage : ce composant ne lit ni Supabase, ni l'API.
 */

import { memo } from 'react';
import { securite, support } from './stadiumIcons';

/** Numéro de support affiché par la maquette (lien wa.me, pas un appel API). */
const SUPPORT_WHATSAPP = 'https://wa.me/22897289785';

function StadiumBandeaux() {
  return (
    <>
      <div className="sd-bandeau sd-bandeau--securite">
        <img src={securite} alt="" aria-hidden="true" className="sd-bandeau-icone" />
        <span className="sd-bandeau-texte">
          <strong>Sécurisé &amp; Fiable</strong>
          <span>Vos transactions sont protégées</span>
        </span>
      </div>

      <a
        className="sd-bandeau sd-bandeau--aide"
        href={SUPPORT_WHATSAPP}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Besoin d'aide ? Contacter le support sur WhatsApp"
      >
        <img src={support} alt="" aria-hidden="true" className="sd-bandeau-icone" />
        <span className="sd-bandeau-texte">
          <strong>Besoin d&apos;aide ?</strong>
          <span>Contactez notre support</span>
        </span>
        <span className="sd-bandeau-pastille" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 2a10 10 0 0 0-8.6 15L2 22l5.2-1.4A10 10 0 1 0 12 2zm0 18a8 8 0 0 1-4.1-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8 8 0 1 1 12 20zm4.5-5.8c-.2-.1-1.4-.7-1.6-.8s-.4-.1-.5.1-.6.8-.8 1-.3.2-.5.1a6.5 6.5 0 0 1-1.9-1.2 7.2 7.2 0 0 1-1.3-1.7c-.1-.2 0-.4.1-.5l.4-.5.2-.4v-.4l-.7-1.7c-.2-.4-.4-.4-.5-.4h-.5a1 1 0 0 0-.7.3 2.9 2.9 0 0 0-.9 2.1 5 5 0 0 0 1.1 2.7 11.4 11.4 0 0 0 4.4 3.9 4.9 4.9 0 0 0 3 .6 2.6 2.6 0 0 0 1.7-1.2 2.1 2.1 0 0 0 .1-1.2c0-.1-.2-.2-.4-.3z" />
          </svg>
        </span>
      </a>
    </>
  );
}

export default memo(StadiumBandeaux);
