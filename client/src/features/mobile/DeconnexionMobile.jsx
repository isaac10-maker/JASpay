/**
 * DeconnexionMobile — la sortie de compte, dans l'onglet « Mon compte ».
 *
 * ===========================================================================
 * POURQUOI CE COMPOSANT EXISTE
 * ===========================================================================
 * La déconnexion a toujours vécu dans le menu de `PageShell` (et dans la barre
 * du stade sur ordinateur). Or, sous 1024 px, ce menu n'est plus rendu : la
 * coquille mobile le remplace par la barre fixe du bas. Le bouton avait donc
 * disparu du téléphone — c'est un oubli de la refonte, corrigé ici.
 *
 * ===========================================================================
 * CE QU'IL FAIT, ET RIEN DE PLUS
 * ===========================================================================
 * Il appelle `signOut()` du contexte d'authentification — la MÊME fonction que
 * le bouton de l'ordinateur, branchée sur `supabase.auth.signOut()`. Aucune
 * règle nouvelle, aucun appel réseau direct.
 *
 * Il n'apparaît QUE sous 1024 px (`md:hidden`) : au-dessus, le bouton existant
 * reste seul, à sa place, comme avant.
 */

import { Icone } from '../stadium/stadiumIcons';

export default function DeconnexionMobile({ email, onSignOut }) {
  return (
    <div className="mt-8 pt-5 border-t border-white/10 md:hidden">
      <p className="text-xs uppercase tracking-wide text-gray-400 mb-1">Compte connecté</p>
      {email && <p className="text-sm text-gray-300 truncate mb-3">{email}</p>}

      <button
        type="button"
        onClick={onSignOut}
        className="ms-deconnexion"
      >
        <Icone nom="logout" className="ms-deconnexion-icone" />
        Se déconnecter
      </button>
    </div>
  );
}
