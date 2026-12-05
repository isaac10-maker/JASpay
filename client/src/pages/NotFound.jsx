import { Link, useLocation } from 'react-router-dom';
import PageShell from '../components/PageShell';

/**
 * NotFound — vraie page 404.
 *
 * AVANT : la route joker de App.jsx faisait `<Navigate to="/" replace />`.
 * Une URL inexistante ne renvoyait donc jamais autre chose que l'accueil, sans
 * le moindre message : une faute de frappe dans un lien, une route renommee ou
 * un ancien lien partage aboutissaient silencieusement sur une autre page. On
 * ne pouvait ni constater l'erreur ni la corriger.
 *
 * ATTENTION SUR LE STATUT HTTP : une application servie en page unique renvoie
 * son index en 200 quelle que soit l'URL, cote serveur statique. Cette page
 * corrige l'experience utilisateur et la lisibilite du probleme ; elle ne
 * change pas le code HTTP de reponse, ce qui demanderait une regle de
 * reecriture ou un rendu serveur. C'est un choix assume, pas un oubli.
 */
export default function NotFound() {
  const location = useLocation();

  return (
    <PageShell>
      <div className="max-w-2xl mx-auto px-4 py-16 sm:py-24 text-center">
        <p className="text-sm font-semibold tracking-[0.3em] text-electric-400 uppercase">
          Erreur 404
        </p>

        <h1 className="mt-4 text-3xl sm:text-4xl font-bold text-white tracking-tight">
          Cette page n&apos;existe pas
        </h1>

        <p className="mt-4 text-white/60 leading-relaxed">
          L&apos;adresse demandée ne correspond à aucune page de JASpay. Elle a pu
          être modifiée, ou le lien qui vous a mené ici est incomplet.
        </p>

        {/* L'adresse fautive est affichee : sans elle, l'utilisateur ne peut ni
            verifier son lien ni le rapporter. Le texte est echappe par React. */}
        <p className="mt-6 text-xs text-white/40 break-all font-mono bg-white/5 border border-white/10 rounded-lg px-3 py-2 inline-block">
          {location.pathname}
          {location.search}
        </p>

        <div className="mt-10 flex flex-col sm:flex-row gap-3 justify-center">
          <Link to="/" className="btn-primary justify-center">
            Retour à l&apos;accueil
          </Link>
          <Link
            to="/dashboard"
            className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl border border-white/15 text-white/80 hover:text-white hover:bg-white/10 transition-colors"
          >
            Mon tableau de bord
          </Link>
        </div>
      </div>
    </PageShell>
  );
}
