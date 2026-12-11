import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
// Le wordmark officiel (1290x200, transparence) etait present dans le depot
// mais importe par AUCUN composant. La barre utilisait jaspay-logo-icon.png :
// 64x35, sans canal alpha, donc un ecran opaque dans la barre de toutes les
// pages. Le mark sert aux emplacements carres et reduits.
// Le logotype « arc vert et blanc + JASpay » est LE MÊME que celui de la
// bannière d'accueil du stade : plus de trait bleu, plus de deux structures
// différentes. L'ancien wordmark (`jaspay-wordmark.png`) n'est pas supprimé,
// il reste disponible si l'ancienne version devait revenir.
import jaspayLockup from '../assets/images/stadium/stadium-lockup.webp';
import jaspayMark from '../assets/images/logos/jaspay-mark.png';
import MenuMarquee from './MenuMarquee';
import MobileShell from './MobileShell';
import { useMobile } from '../hooks/useMobile';
// Les mêmes icônes 3D que le stade : un onglet garde son pictogramme partout
// dans l'application. Aucune requête réseau, ce sont des fichiers du bundle.
import { Icone } from '../features/stadium/stadiumIcons';
import fondPages from '../assets/images/stadium/stadium-fond-pages.webp';
import fondPagesPortrait from '../assets/images/stadium/stadium-fond-pages-portrait.webp';

/**
 * PageShell — squelette commun aux pages de l'application.
 *
 * Avant ce composant, chaque page recopiait sa propre barre : seule la page
 * d'accueil en avait une, les autres (dépôt, retrait, transactions, numéros)
 * n'avaient aucun menu. La barre vivait donc dans `Dashboard.jsx`, ce qui
 * obligeait à la dupliquer à chaque nouvelle page.
 *
 * Ici la barre est unique et partagée :
 *   - logo officiel JASpay (asset `jaspay-logo.png`) ;
 *   - liens de navigation avec état actif (`NavLink`) ;
 *   - bloc utilisateur + déconnexion ;
 *   - menu mobile (aucun menu n'existait sous 768 px auparavant) ;
 *   - bandeau défilant (MenuMarquee) collé sous la barre.
 *
 * Le contenu de la page est passé en `children` et rendu sous la barre.
 * `sticky` (et non `fixed`) : la barre occupe sa hauteur dans le flux, donc
 * elle ne recouvre jamais le début de la page.
 */
export default function PageShell({ children, maxWidth = 'max-w-7xl' }) {
  const { user, signOut, isAdmin, isSuperAdmin, isAgent, isModerator } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const mobile = useMobile();

  /* SOUS 1024 px : LA COQUILLE MOBILE PREND LE RELAIS.
     Même contenu, même logique, mais un header compact collant et une barre de
     navigation fixe en bas — sur toutes les pages, conformément à la décision
     du propriétaire. Le contenu passé en `children` est rendu tel quel : aucune
     page ne change de comportement, seule son enveloppe change. */
  if (mobile) {
    return <MobileShell>{children}</MobileShell>;
  }

  const isAdminOrAgent = isSuperAdmin || isAdmin || isAgent || isModerator;

  const links = [
    { to: '/', label: 'Accueil', end: true, icone: 'home' },
    { to: '/depot', label: 'Dépôt', icone: 'wallet' },
    { to: '/retrait', label: 'Retrait', icone: 'upload' },
    { to: '/transactions', label: 'Mes transactions', icone: 'history' },
    { to: '/saved-numbers', label: 'Mes numéros', icone: 'notebook' },
  ];

  return (
    <>
      {/* Fond commun aux pages réelles : la PELOUSE DU STADE, sans les plots ni
          le titre. C'est la même image que l'accueil, nettoyée de ses
          plateformes et assombrie : Dépôt, Retrait, Transactions et Mes numéros
          baignent donc dans le même univers que le stade, sans que le fond ne
          concurrence le contenu.

          POURQUOI ICI, EN FRÈRE ET NON EN ENFANT : le conteneur ci-dessous est
          en `position: relative`, ce qui crée un contexte d'empilement. Un
          enfant en `z-index: -1` passerait derrière le fond de ce conteneur et
          deviendrait invisible. En frère, il reste dans le contexte de la page
          et se place derrière tout le contenu, de façon fiable.
          `aria-hidden` + `alt` vide : c'est un décor, il ne dit rien.
          Deux fichiers (paysage / portrait) : le recadrage n'est pas le même,
          et une seule image étirée donnerait une pelouse déformée. */}
      <picture className="page-shell-fond" aria-hidden="true">
        <source media="(max-width: 767px)" srcSet={fondPagesPortrait} />
        <img src={fondPages} alt="" aria-hidden="true" draggable="false" decoding="async" />
      </picture>

    <div
      // Pas de fond opaque ici : les calques de fond (étoiles, scènes sportives)
      // sont en `fixed z-[-1]` ; un `bg-space-900` sur ce conteneur les masquerait
      // entièrement. La couleur de repli est portée par <body> dans index.css.
      className="page-shell-contenu min-h-screen text-white relative overflow-x-clip"
      style={{ '--back-top': '6.5rem' }}
    >
      <nav className="sticky top-0 z-50">
        {/* Bandeau défilant : messages définis par l'admin, sinon messages du jour */}
        <MenuMarquee />
        <div className="border-b border-stadium-cyan/15 bg-stadium-nuit/85 backdrop-blur-md">
          <div className={`${maxWidth} mx-auto px-4 sm:px-6 lg:px-8`}>
            <div className="flex items-center justify-between h-16 gap-3">
              {/* Logo officiel : icône fournie (jaspay-logo-icon.png, 64x35),
                  intégrée dans la barre existante. Le libellé texte prend le
                  relais sur les très petits écrans. */}
              <Link to="/" className="flex items-center gap-2 shrink-0" aria-label="JASpay — Accueil">
                {/* Wordmark entier a partir de 640 px, mark seul en dessous :
                    le wordmark reduit a 375 px deviendrait illisible, et le
                    mark garde une proportion carree propre. */}
                <img
                  src={jaspayLockup}
                  alt="JASpay"
                  className="hidden sm:block h-8 w-auto drop-shadow-[0_0_14px_rgba(34,211,238,0.35)]"
                  width="480"
                  height="104"
                  decoding="async"
                  // React 18.3 ne connait pas `fetchPriority` (ajout React 19) : il
                  // le passe en attribut inconnu, ce qui declenche un avertissement
                  // React a chaque rendu. On utilise l'attribut HTML natif en
                  // minuscules — meme effet navigateur, aucun bruit console. Ne pas
                  // revenir a la casse camelCase tant que React < 19.
                  fetchpriority="high"
                />
                <img
                  src={jaspayMark}
                  alt="JASpay"
                  className="sm:hidden h-8 w-8 rounded-lg"
                  width="128"
                  height="128"
                  decoding="async"
                  // React 18.3 ne connait pas `fetchPriority` (ajout React 19) : il
                  // le passe en attribut inconnu, ce qui declenche un avertissement
                  // React a chaque rendu. On utilise l'attribut HTML natif en
                  // minuscules — meme effet navigateur, aucun bruit console. Ne pas
                  // revenir a la casse camelCase tant que React < 19.
                  fetchpriority="high"
                />
              </Link>

              {/* Liens — desktop */}
              <div className="hidden md:flex items-center gap-1 flex-1 justify-center">
                {links.map((link) => (
                  <NavLink
                    key={link.to}
                    to={link.to}
                    end={link.end}
                    className={({ isActive }) =>
                      `inline-flex items-center gap-2 text-sm font-medium px-3.5 py-2.5 rounded-lg transition-all duration-200 ${
                        isActive
                          ? 'border border-stadium-cyan/40 bg-stadium-cyan/10 text-stadium-cyan shadow-[0_0_15px_rgba(34,211,238,0.25)]'
                          : 'border border-transparent text-stadium-cendre hover:bg-white/5 hover:text-stadium-brume'
                      }`
                    }
                  >
                    {link.icone && <Icone nom={link.icone} className="h-4 w-4 shrink-0" />}
                    {link.label}
                  </NavLink>
                ))}
                {isAdminOrAgent && (
                  <NavLink
                    to="/admin"
                    className="rounded-lg border border-stadium-vert/40 bg-stadium-vert/10 px-3.5 py-2.5 text-sm font-medium text-stadium-vert"
                  >
                    Administration
                  </NavLink>
                )}
              </div>

              {/* Bloc utilisateur + menu mobile */}
              <div className="flex items-center gap-3 shrink-0">
                <div className="hidden md:flex flex-col items-end">
                  <p className="max-w-[14rem] truncate text-sm font-medium text-stadium-brume">{user?.email}</p>
                </div>
                <button
                  onClick={signOut}
                  className="btn-danger text-xs px-3 py-1.5 hidden sm:block"
                >
                  Déconnexion
                </button>
                <button
                  type="button"
                  onClick={() => setMenuOpen((v) => !v)}
                  aria-expanded={menuOpen}
                  aria-label={menuOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
                  className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg text-stadium-cendre transition-colors hover:bg-white/10 hover:text-stadium-brume focus:outline-none focus-visible:ring-2 focus-visible:ring-stadium-cyan"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
                    {menuOpen ? (
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    ) : (
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
                    )}
                  </svg>
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Panneau mobile */}
        {menuOpen && (
          <div className="border-b border-stadium-cyan/15 bg-stadium-nuit/95 backdrop-blur-md md:hidden">
            <div className="px-4 sm:px-6 py-3 space-y-1">
              {links.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  end={link.end}
                  onClick={() => setMenuOpen(false)}
                  className={({ isActive }) =>
                    `block text-sm font-medium rounded-lg px-4 py-3 transition-colors ${
                      isActive
                        ? 'border border-stadium-cyan/40 bg-stadium-cyan/10 text-stadium-cyan'
                        : 'text-stadium-cendre hover:bg-white/5 hover:text-stadium-brume'
                    }`
                  }
                >
                  {link.label}
                </NavLink>
              ))}
              {isAdminOrAgent && (
                <NavLink
                  to="/admin"
                  onClick={() => setMenuOpen(false)}
                  className="block rounded-lg border border-stadium-vert/40 bg-stadium-vert/10 px-4 py-3 text-sm font-medium text-stadium-vert"
                >
                  Administration
                </NavLink>
              )}
              <div className="pt-2 mt-2 border-t border-white/10">
                <p className="truncate px-4 py-2 text-xs text-stadium-cendre">{user?.email}</p>
                <button
                  onClick={() => {
                    setMenuOpen(false);
                    signOut();
                  }}
                  className="w-full text-left text-sm font-medium rounded-lg px-4 py-3 text-danger-400 hover:bg-danger-500/10 transition-colors"
                >
                  Déconnexion
                </button>
              </div>
            </div>
          </div>
        )}
      </nav>

      {children}
    </div>
    </>
  );
}
