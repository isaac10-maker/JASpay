/**
 * StadiumLab — route de laboratoire du Stadium Experience.
 *
 * Cette route n'existe QU'EN DÉVELOPPEMENT (`import.meta.env.DEV`). En
 * production, App.jsx ne la déclare pas, le composant n'est même pas importé,
 * et /stadium-lab tombe sur la page 404.
 *
 * Elle est volontairement très mince : tout le prototype vit dans
 * StadiumExperience, pour que l'intégration future n'ait qu'à monter ce
 * composant à l'endroit voulu.
 *
 * POURQUOI CE FICHIER NE FAIT AUCUN APPEL D'AUTHENTIFICATION
 * ----------------------------------------------------------
 * Le laboratoire doit être consultable sans session : c'est un écran de revue
 * visuelle, il ne lit aucune donnée utilisateur. Il ne consomme donc ni
 * `useAuth`, ni `ProtectedRoute`, ni Supabase — et il ne déclenche aucune
 * redirection vers /login ou vers un fournisseur OAuth.
 *
 * La route est déjà déclarée hors de toute garde dans App.jsx. Ce composant
 * reste néanmoins ceinturé d'une frontière d'erreur locale : si un jour un
 * composant parent (garde d'authentification, contexte, futur wrapper) lève
 * une exception pendant le rendu, la scène reste affichée avec un message
 * lisible plutôt que de laisser l'utilisateur devant une page blanche ou une
 * redirection silencieuse.
 */

import { Component } from 'react';
import StadiumExperience from './StadiumExperience';

class FrontiereLocale extends Component {
  constructor(props) {
    super(props);
    this.state = { erreur: null };
  }

  static getDerivedStateFromError(erreur) {
    return { erreur };
  }

  componentDidCatch(erreur, info) {
    // Trace utile à la revue : on veut savoir ce qui a cassé, pas le masquer.
    console.error('[stadium-lab] erreur de rendu :', erreur, info?.componentStack);
  }

  render() {
    if (this.state.erreur) {
      return (
        <div
          role="alert"
          style={{
            minHeight: '100svh',
            display: 'grid',
            placeItems: 'center',
            padding: '24px',
            background: '#050b18',
            color: '#e8f4ff',
            fontFamily: 'system-ui, sans-serif',
            textAlign: 'center',
          }}
        >
          <div>
            <h1 style={{ fontSize: '1.1rem', margin: 0 }}>Le laboratoire n’a pas pu s’afficher</h1>
            <p style={{ opacity: 0.7, fontSize: '0.85rem', maxWidth: 420, marginTop: 8 }}>
              {String(this.state.erreur?.message || this.state.erreur)}
            </p>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function StadiumLab() {
  return (
    <FrontiereLocale>
      <StadiumExperience />
    </FrontiereLocale>
  );
}
