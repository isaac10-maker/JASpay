/**
 * MobileShell — l'enveloppe commune des téléphones et tablettes.
 *
 * ===========================================================================
 * POURQUOI UNE COQUILLE SÉPARÉE
 * ===========================================================================
 * Au-dessus de 1024 px, l'application garde l'expérience du stade (plots,
 * balle, caméra) et sa barre `PageShell` : rien ne change pour l'ordinateur.
 *
 * En dessous, cette coquille prend le relais et n'expose que ce dont un écran
 * tactile a besoin :
 *   - un header COMPACT et collant (logo, notifications, profil silhouette) ;
 *   - la même barre de navigation FIXE en bas, sur toutes les pages ;
 *   - le bandeau d'annonces du jour, collé sous le header ;
 *   - le contenu, qui défile naturellement entre les deux.
 *
 * ===========================================================================
 * CE QU'ELLE NE FAIT PAS
 * ===========================================================================
 * Aucune requête métier : elle n'interroge ni Supabase ni les Edge Functions,
 * et ne modifie aucune règle. Les pages qu'elle enveloppe (Dépôt, Retrait,
 * Transactions…) gardent leur logique intacte — seule leur enveloppe change.
 */

import { useEffect } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Icone } from '../features/stadium/stadiumIcons';
import lockupStade from '../assets/images/stadium/stadium-lockup.webp';
import StadiumAnnonces from '../features/stadium/StadiumAnnonces';
import StadiumNotifications from '../features/stadium/StadiumNotifications';
import { useTransactionNotifications } from '../hooks/useTransactionNotifications';
import '../styles/mobile-shell.css';
import '../styles/mobile-pages.css';

/**
 * Les cinq destinations, dans l'ordre validé par le propriétaire.
 * `fin` marque la route d'accueil : `NavLink` ne doit pas la considérer active
 * sur toutes les pages (`end`).
 */
export const DESTINATIONS_MOBILE = [
  { to: '/', label: 'Accueil', court: 'Accueil', icone: 'home', fin: true },
  { to: '/depot', label: 'Dépôt', court: 'Dépôt', icone: 'wallet' },
  { to: '/transactions', label: 'Transactions', court: 'Trans.', icone: 'history' },
  { to: '/retrait', label: 'Retrait', court: 'Retrait', icone: 'upload' },
  { to: '/saved-numbers', label: 'Mon compte', court: 'Compte', icone: 'user' },
];

function BarreBasse({ avecAdmin }) {
  return (
    <nav className="ms-barre" aria-label="Navigation principale">
      {DESTINATIONS_MOBILE.map((d) => (
        <NavLink
          key={d.to}
          to={d.to}
          end={d.fin}
          className={({ isActive }) => `ms-barre-lien${isActive ? ' ms-barre-lien--actif' : ''}`}
        >
          {({ isActive }) => (
            <>
              <Icone nom={d.icone} className="ms-barre-icone" halo={isActive} />
              <span className="ms-barre-nom">{d.court}</span>
            </>
          )}
        </NavLink>
      ))}
      {avecAdmin && (
        <NavLink
          to="/admin"
          className={({ isActive }) => `ms-barre-lien${isActive ? ' ms-barre-lien--actif' : ''}`}
        >
          <Icone nom="gear" className="ms-barre-icone" />
          <span className="ms-barre-nom">Admin</span>
        </NavLink>
      )}
    </nav>
  );
}

export default function MobileShell({ children }) {
  const { user, isAdmin, isSuperAdmin, isAgent, isModerator } = useAuth();
  const { pathname } = useLocation();

  /* Les retours de dépôt et de retrait, en temps réel.
     C'est le MÊME abonnement que celui de l'accueil et de la page Transactions
     (Realtime sur `transactions`, cloisonné par les politiques RLS déjà en
     place) : aucune requête nouvelle, aucun droit élargi. Il alimente le
     panneau existant `StadiumNotifications` — le composant de l'itération 9,
     réutilisé tel quel plutôt que réinventé pour le mobile. */
  const { notifications: retoursOperations } = useTransactionNotifications({
    portee: 'utilisateur',
    userId: user?.id || null,
  });

  const avecAdmin = isSuperAdmin || isAdmin || isAgent || isModerator;
  const prenom = user?.user_metadata?.full_name?.split(' ')[0] || null;

  // Un changement de page remonte en haut : sans cela, on arrivait au milieu
  // d'une page parce que la précédente était longue. `behavior: 'instant'`
  // évite un défilement animé parasite pendant une transition.
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [pathname]);

  return (
    <div className="ms-racine">
      <header className="ms-header">
        <Link to="/" className="ms-marque" aria-label="JASpay — accueil">
          {/* Le header reprend LE MÊME lockup que la bannière d'accueil : l'arc
              vert et blanc, puis « JAS » en blanc et « pay » en vert. Ce n'est
              pas un déplacement — la bannière garde le sien — mais le même
              fichier affiché aux deux endroits. Les deux « JASpay » ont donc
              rigoureusement la même structure, et il n'y a plus de trait bleu
              puisque ce lockup n'en a jamais eu. */}
          <img src={lockupStade} alt="JASpay" height="30" width="139" decoding="async" fetchpriority="high" />
        </Link>

        <div className="ms-header-droite">
          {prenom && <span className="ms-bonjour">Bonjour, <strong>{prenom}</strong></span>}
          {/* La cloche ouvre le VRAI centre de notifications : autorisation,
              interrupteurs et journal des opérations. Le composant gère sa
              pastille, son panneau et son état d'autorisation. */}
          <span className="ms-rond ms-rond--cloche">
            <StadiumNotifications operations={retoursOperations} />
          </span>
          <Link to="/saved-numbers" className="ms-rond ms-rond--profil" aria-label="Mon compte">
            {/* Profil = silhouette humaine (tête et épaules), jamais des initiales. */}
            <Icone nom="user" className="ms-rond-icone" />
          </Link>
        </div>
      </header>

      {/* Le bandeau d'annonces du jour, collé sous le header — le même que sur
          l'accueil de l'ordinateur. Le message entre SOUS le petit « JASpay »
          qui l'ouvre : il semble surgir de derrière lui. */}
      <StadiumAnnonces />

      <main className="ms-contenu">{children}</main>

      <BarreBasse avecAdmin={avecAdmin} />
    </div>
  );
}
