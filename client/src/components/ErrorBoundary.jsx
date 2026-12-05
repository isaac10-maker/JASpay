import { Component } from 'react';

/**
 * ErrorBoundary — filet de securite de rendu.
 *
 * POURQUOI
 * --------
 * Sans limite d'erreur, une exception levee pendant le rendu d'un composant
 * demonte tout l'arbre React : l'utilisateur obtient une page blanche, sans
 * texte, sans bouton, sans explication. C'est le pire etat possible, parce
 * qu'il ne se distingue pas d'un chargement en cours ni d'une coupure reseau.
 *
 * CE QUE CETTE LIMITE ATTRAPE, ET CE QU'ELLE N'ATTRAPE PAS
 * --------------------------------------------------------
 * Elle attrape les erreurs de rendu, de constructeur et de cycle de vie des
 * composants enfants. Elle n'attrape PAS :
 *   - les erreurs asynchrones (promesses rejetees, `setTimeout`) — elles
 *     remontent a `window` et doivent etre traitees a la source ;
 *   - les erreurs de gestionnaire d'evenement ;
 *   - les erreurs levees dans la limite elle-meme.
 * Ces limites sont celles de React : les taire serait faux. Un ecouteur
 * `unhandledrejection` global relève d'un autre chantier, non traite ici.
 *
 * Aucune donnee technique n'est affichee a l'ecran : un message d'erreur brut
 * peut contenir une adresse, un fragment de requete ou une valeur personnelle.
 * Le detail reste dans la console, pour le developpement.
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { erreur: null };
  }

  static getDerivedStateFromError(erreur) {
    return { erreur };
  }

  componentDidCatch(erreur, infos) {
    // Trace technique cote client uniquement. Aucun envoi reseau : il n'existe
    // pas de collecte d'erreurs cote serveur dans ce projet, et en inventer une
    // reviendrait a envoyer des donnees vers un endroit non prevu.
    console.error('[ErrorBoundary] erreur de rendu :', erreur, infos);
  }

  reinitialiser = () => {
    this.setState({ erreur: null });
  };

  render() {
    if (!this.state.erreur) return this.props.children;

    return (
      <div className="min-h-screen bg-space-900 flex items-center justify-center px-4">
        <div className="max-w-lg w-full text-center">
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
            Cette page n&apos;a pas pu s&apos;afficher
          </h1>

          <p className="mt-4 text-white/60 leading-relaxed">
            Une erreur inattendue s&apos;est produite pendant l&apos;affichage. Vos
            données n&apos;ont pas été modifiées par ce problème.
          </p>

          <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center">
            {/* Retenter le rendu a le merite de preserver l'etat de
                l'application ; c'est le premier reflexe a avoir. */}
            <button type="button" onClick={this.reinitialiser} className="btn-primary justify-center">
              Réessayer
            </button>
            <a
              href="/"
              className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl border border-white/15 text-white/80 hover:text-white hover:bg-white/10 transition-colors"
            >
              Revenir à l&apos;accueil
            </a>
          </div>

          <p className="mt-8 text-xs text-white/30">
            Si le problème persiste, rechargez la page.
          </p>
        </div>
      </div>
    );
  }
}
