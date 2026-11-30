/**
 * PageDecor — décor de fond (scènes sportives + objets flottants).
 *
 * PÉRIMÈTRE VOLONTAIREMENT RESTREINT
 * Ce composant ne doit être monté que sur trois pages :
 *   Accueil (Dashboard), Connexion (Login), Inscription (Register).
 *
 * Il n'est JAMAIS monté derrière Dépôt, Retrait, Mes transactions,
 * Mes numéros ni l'administration : ces écrans demandent de la concentration
 * (saisie de montants, de codes OTP, de coordonnées) et un fond animé y nuit.
 *
 * Avant ce composant, `PageShell` montait `BackgroundRotation` et
 * `FloatingElements` de façon inconditionnelle : le décor apparaissait donc
 * aussi sur Dépôt, Retrait, Mes transactions et Mes numéros. Le montage est
 * désormais explicite, page par page.
 *
 * Accessibilité et sobriété :
 *   - conteneur `aria-hidden` : rien à annoncer aux lecteurs d'écran ;
 *   - `pointer-events: none` : ne capte aucun clic ni tapotement ;
 *   - masqué sous 768 px (`hidden md:block`) : sur mobile le décor coûterait
 *     des kilo-octets et de la batterie pour un visuel à peine perceptible ;
 *   - animations uniquement en CSS, coupées par `prefers-reduced-motion`
 *     (géré dans chaque composant enfant et dans index.css).
 */

import BackgroundRotation from './BackgroundRotation';
import FloatingElements from './FloatingElements';

export default function PageDecor() {
  return (
    <div className="hidden md:block" aria-hidden="true" style={{ pointerEvents: 'none' }}>
      <BackgroundRotation />
      <FloatingElements />
    </div>
  );
}
