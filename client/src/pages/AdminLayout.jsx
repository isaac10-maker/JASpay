import { useState, useEffect } from 'react';
import { NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ADMIN_ICONS, IconFallback } from '../components/icons/AdminIcons';
import NotificationBell from '../components/NotificationBell';
import { useAdminNotifications } from '../hooks/useAdminNotifications';
import { useAuth } from '../context/AuthContext';
import fondPages from '../assets/images/stadium/stadium-fond-pages.webp';
import fondPagesPortrait from '../assets/images/stadium/stadium-fond-pages-portrait.webp';

/**
 * AdminLayout — Disposition de l'espace administrateur (thème spatial).
 * N'est jamais rendue dans la navigation des utilisateurs ordinaires.
 * Le contrôle d'accès est effectué côté serveur (backend + RLS).
 */
export default function AdminLayout() {
  const { user, userRoles, isAuthenticated, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const isAdminOrSuper = userRoles.includes('super_admin') || userRoles.includes('admin');
  const estAgentSeul = !isAdminOrSuper && userRoles.includes('agent');

  // Notifications administratives : table dediee `admin_notifications`, chaque
  // ligne adressee a UN destinataire. L'abonnement est installe ICI, une seule
  // fois, pour tout l'espace administrateur — c'est le point d'entree commun.
  // L'installer dans chaque page ouvrirait autant d'abonnements que de pages.
  //
  // La lecture initiale est faite par le hook : une notification emise pendant
  // une absence est retrouvee au retour, elle ne depend pas de Realtime.
  const peutEcouter = isAuthenticated && (isAdminOrSuper || estAgentSeul);
  const { notifications, nonLues, lire, toutLire } = useAdminNotifications({
    userId: user?.id || null,
    actif: peutEcouter,
  });

  const sidebarItems = [
    { path: '/admin', label: 'Tableau de bord' },
    { path: '/admin/users', label: 'Utilisateurs' },
    { path: '/admin/transactions', label: 'Transactions' },
    { path: '/admin/agents', label: 'Agents et rôles' },
    { path: '/admin/config', label: 'Configuration' },
    { path: '/admin/announcements', label: 'Annonces' },
    { path: '/admin/audit', label: 'Surveillance' },
  ];

  // Vérifier si l'utilisateur a accès à l'admin
  if (!isAuthenticated || !isAdminOrSuper) {
    return <Navigate to="/login" replace />;
  }

  // Menu mobile. Sous 768 px, la barre laterale est `hidden md:flex` et il
  // n'existait AUCUN equivalent : l'administration n'avait aucune navigation
  // sur telephone, seuls l'en-tete et le contenu restaient visibles.
  //
  // La liste `sidebarItems` est la meme que celle du bureau : une seule source
  // de donnees, donc aucune route ni autorisation dupliquee.
  const [menuOuvert, setMenuOuvert] = useState(false);

  // Fermeture automatique au changement de page : sans cela, le panneau reste
  // ouvert par-dessus le contenu apres un clic.
  useEffect(() => {
    setMenuOuvert(false);
  }, [location.pathname]);

  // Fermeture au clavier (Echap) : un panneau modal doit pouvoir etre ferme
  // sans souris.
  useEffect(() => {
    if (!menuOuvert) return undefined;
    const surTouche = (e) => {
      if (e.key === 'Escape') setMenuOuvert(false);
    };
    window.addEventListener('keydown', surTouche);
    return () => window.removeEventListener('keydown', surTouche);
  }, [menuOuvert]);

  const handleLogout = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  return (
    <>
      {/* Le stade est aussi le décor de l'administration : la pelouse commune,
          posée derrière tout le contenu. C'est le même fichier que celui des
          pages utilisateur, donc aucun téléchargement supplémentaire.
          `z-index: 0` + contenu remonté d'un cran : l'ordre est explicite. */}
      <picture className="page-shell-fond" aria-hidden="true">
        <source media="(max-width: 767px)" srcSet={fondPagesPortrait} />
        <img src={fondPages} alt="" aria-hidden="true" draggable="false" decoding="async" />
      </picture>

    <div className="page-shell-contenu min-h-screen flex flex-col overflow-x-hidden">
      {/* Barre supérieure admin - glassmorphism */}
      <header className="bg-space-900/80 backdrop-blur-md border-b border-white/10 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-3 shrink-0">
              <div className="w-9 h-9 bg-gradient-to-br from-electric-500 to-marine-900 rounded-xl flex items-center justify-center shrink-0 shadow-[0_0_20px_rgba(14,165,233,0.4)]">
                <span className="text-white font-bold text-sm">J</span>
              </div>
              <span className="font-bold text-lg text-white tracking-tight">JASpay Admin</span>
            </div>
            <div className="flex items-center gap-2 sm:gap-4 min-w-0">
              <span className="hidden sm:inline text-sm text-white/70 truncate max-w-[14rem]">
                {user?.email}
              </span>
              <span className="hidden sm:inline text-xs text-electric-300 bg-electric-500/10 px-2 py-1 rounded border border-electric-500/20">
                {userRoles.length > 0 ? userRoles.join(', ') : 'admin'}
              </span>
              {/* Cloche : compteur des nouvelles demandes + liste courte.
                  Le panneau est alimente par l'abonnement Realtime ci-dessus. */}
              <NotificationBell
                notifications={notifications}
                compteur={nonLues}
                onLire={lire}
                onToutLire={toutLire}
              />

              <button
                onClick={handleLogout}
                className="text-sm text-white/70 hover:text-electric-400 transition-colors whitespace-nowrap"
              >
                Déconnexion
              </button>

              {/* Bouton du menu mobile — la barre laterale n'existe pas sous 768 px */}
              <button
                type="button"
                onClick={() => setMenuOuvert((v) => !v)}
                aria-expanded={menuOuvert}
                aria-controls="menu-admin-mobile"
                aria-label={menuOuvert ? 'Fermer le menu' : 'Ouvrir le menu'}
                className="md:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-white/15 text-white/80 hover:text-white hover:bg-white/10 transition-colors"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
                  {menuOuvert ? (
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  ) : (
                    <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
                  )}
                </svg>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Panneau de navigation mobile — meme liste que la barre laterale */}
      {menuOuvert && (
        <div
          id="menu-admin-mobile"
          className="md:hidden bg-space-900/95 backdrop-blur-md border-b border-white/10"
        >
          <nav className="px-4 py-3 space-y-1" aria-label="Navigation administration">
            {sidebarItems.map((item) => {
              const isActive =
                location.pathname === item.path ||
                (item.path !== '/admin' && location.pathname.startsWith(item.path));
              const Icone = ADMIN_ICONS[item.path] || IconFallback;

              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-colors ${
                    isActive
                      ? 'bg-white/10 text-white border border-electric-500/30'
                      : 'text-white/60 hover:text-white hover:bg-white/5 border border-transparent'
                  }`}
                >
                  <Icone className="w-5 h-5 shrink-0" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>
        </div>
      )}

      <div className="flex flex-1 min-h-0">
        {/* Sidebar - glassmorphism flottante */}
        <aside className="hidden md:flex shrink-0 w-64 bg-white/5 border-r border-white/10 backdrop-blur-md flex-col z-30">
          <div className="p-4">
            <nav className="space-y-1">
              {sidebarItems.map((item) => {
                const isActive = location.pathname === item.path ||
                  (item.path !== '/admin' && location.pathname.startsWith(item.path));
                const Icone = ADMIN_ICONS[item.path] || IconFallback;
                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 ${
                      isActive
                        ? 'bg-white/10 text-white border border-electric-500/30 shadow-[0_0_15px_rgba(14,165,233,0.15)]'
                        : 'text-white/50 hover:text-white hover:bg-white/5 hover:border-white/10'
                    }`}
                  >
                    <Icone className="w-5 h-5 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>
          </div>
        </aside>

        {/* Contenu principal */}
        <main className="admin-main flex-1 min-w-0 overflow-y-auto overflow-x-hidden p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
    </>
  );
}
