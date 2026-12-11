import { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ProtectedRoute, PublicOnlyRoute } from './components/RouteGuards';
import Login from './pages/Login';
import Register from './pages/Register';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import AuthCallback from './pages/AuthCallback';
import CGU from './pages/CGU';
import Confidentialite from './pages/Confidentialite';
// Dashboard n'est PLUS route : le stade est l'accueil. Le fichier reste dans
// le depot (l'ecran de reference existe toujours), mais il n'entre plus dans
// le bundle. Si un jour un tableau de bord classique revient, il suffit de le
// rebrancher sur une route.
import Deposit from './pages/Deposit';
import Withdraw from './pages/Withdraw';
import Transactions from './pages/Transactions';
import SavedNumbers from './pages/SavedNumbers';
import TransactionDetail from './pages/TransactionDetail';
import AdminLayout from './pages/AdminLayout';
import AdminDashboard from './pages/AdminDashboard';
import AdminUsers from './pages/AdminUsers';
import AdminAgents from './pages/AdminAgents';
import AdminTransactions from './pages/AdminTransactions';
import AdminConfig from './pages/AdminConfig';
import AdminAnnouncements from './pages/AdminAnnouncements';
import AdminSurveillance from './pages/AdminSurveillance';
import Starfield from './components/Starfield';
import BandeAnnoncesGlobale from './components/BandeAnnoncesGlobale';
import NotFound from './pages/NotFound';
import ErrorBoundary from './components/ErrorBoundary';

// Le laboratoire du Stadium Experience est charge A LA DEMANDE.
//
// Pourquoi : il embarque deux decors (~480 Ko) et son propre CSS. Importe
// statiquement, il alourdirait le bundle de TOUS les utilisateurs alors que
// personne ne visite /stadium-lab en production. Avec `lazy`, Vite en fait un
// paquet separe, telecharge uniquement si la route est reellement ouverte.
//
// Le ternaire sur `import.meta.env.PROD` est resolu a la COMPILATION : la
// branche de production ne contient aucune reference au laboratoire.
//
// Condition : `import.meta.env.DEV` et RIEN d'autre. `!PROD` etait trop large
// (vrai aussi pour un build de previsualisation) ; `DEV` n'est vrai que pour le
// serveur de developpement, donc la route disparait des le build de production.
const StadiumLab = import.meta.env.DEV
  ? lazy(() => import('./features/stadium/StadiumLab'))
  : null;

// PHASE 3 — l'expérience immersive devient l'accueil RÉEL des utilisateurs
// connectés. Chargée à la demande, comme le laboratoire : elle embarque deux
// décors (~480 Ko) et son propre CSS, qui n'ont pas à peser sur le premier
// écran des autres pages. Le composant n'est téléchargé qu'à l'ouverture de /.
const StadiumAccueil = lazy(() => import('./features/stadium/StadiumAccueil'));

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <BrowserRouter>
          <div className="min-h-screen">
          <Starfield />
          {/* La Navbar globale vivait ici et faisait 64 px de haut (fixed top-0). Aucun
              wrapper ne compensait cette hauteur, donc le haut de chaque page passait
              sous la barre. Elle est retirée : chaque section gère désormais sa propre
              barre (Navbar dans les pages publiques, barre admin dans AdminLayout). */}
            <Routes>
            {/* ── Laboratoire du Stadium Experience ────────────────────────
                DECLARE EN PREMIER, ET HORS DE TOUTE GARDE.

                C'est volontaire et c'est la garantie qui compte : la route ne
                doit dependre ni de <ProtectedRoute>, ni de <PublicOnlyRoute>,
                ni d'un futur garde ajoute autour des autres routes. Placee ici,
                en tete du routeur et sans element parent, aucun composant
                d'authentification ne peut capturer /stadium-lab et renvoyer
                vers /login (ni vers la connexion Google).

                Aucune authentification n'est desactivee pour autant : les
                routes utilisateur et administrateur gardent exactement leurs
                protections, et Supabase Auth n'est pas touche.

                En production, `import.meta.env.DEV` vaut false : la route
                n'existe pas, le composant n'est pas importe, et /stadium-lab
                tombe sur la page 404 comme n'importe quelle adresse inconnue. */}
            {import.meta.env.DEV && StadiumLab && (
              <Route
                path="/stadium-lab"
                element={
                  <Suspense fallback={null}>
                    <StadiumLab />
                  </Suspense>
                }
              />
            )}

            {/* Visiteurs uniquement : un utilisateur connecté est renvoyé à l'accueil */}
            <Route element={<PublicOnlyRoute />}>
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
            </Route>

            {/* Pages accessibles à tous (liens reçus par e-mail, pages légales) */}
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/auth/reset-password" element={<Navigate to="/reset-password" replace />} />
            <Route path="/auth/callback" element={<AuthCallback />} />
            <Route path="/cgu" element={<CGU />} />
            <Route path="/confidentialite" element={<Confidentialite />} />

            {/* Utilisateur connecté */}
            <Route element={<ProtectedRoute />}>
              {/* PHASE 3 — la racine devient le Stadium : on choisit sa
                  destination dans un stade, le ballon roule, puis la route
                  réelle s'ouvre. Placée DANS <ProtectedRoute>, donc soumise
                  exactement aux mêmes contrôles que la page qu'elle remplace.
                  Pas de route /dashboard en doublon : le stade est l'accueil,
                  et « Mon compte » mène à la gestion des numéros enregistrés,
                  seule page de compte qui existe réellement. */}
              <Route
                path="/"
                element={
                  <Suspense fallback={null}>
                    <StadiumAccueil />
                  </Suspense>
                }
              />

              <Route path="/depot" element={<Deposit />} />
              <Route path="/retrait" element={<Withdraw />} />
              <Route path="/transactions" element={<Transactions />} />
              <Route path="/transactions/:id" element={<TransactionDetail />} />
              <Route path="/saved-numbers" element={<SavedNumbers />} />
            </Route>

            {/* Administration (contrôle réel côté serveur + RLS) */}
            <Route element={<ProtectedRoute requiredRole="admin" />}>
              <Route element={<AdminLayout />}>
                <Route path="admin" element={<AdminDashboard />} />
                <Route path="admin/users" element={<AdminUsers />} />
                <Route path="admin/agents" element={<AdminAgents />} />
                <Route path="admin/transactions" element={<AdminTransactions />} />
                <Route path="admin/config" element={<AdminConfig />} />
                <Route path="admin/announcements" element={<AdminAnnouncements />} />
                <Route path="admin/audit" element={<AdminSurveillance />} />
              </Route>
            </Route>

            {/* Adresse inconnue */}
            <Route path="*" element={<NotFound />} />
            </Routes>

            {/* La bande d'annonces du coin : montée une fois, valable sur toutes
                les pages, et masquée d'elle-même sur les écrans de connexion,
                les pages légales, l'administration et le laboratoire. */}
            <BandeAnnoncesGlobale />
          </div>
        </BrowserRouter>
      </AuthProvider>
    </ErrorBoundary>
  );
}
