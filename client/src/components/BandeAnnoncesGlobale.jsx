/**
 * BandeAnnoncesGlobale — la bande du coin, montée une seule fois pour toute
 * l'application.
 *
 * ===========================================================================
 * POURQUOI ICI ET PAS DANS UNE PAGE
 * ===========================================================================
 * La bande doit apparaître sur TOUTES les pages — accueil, dépôt, retrait,
 * transactions, compte, ordinateur comme téléphone — sans que chaque page ait à
 * la connaître. Elle est donc posée à côté du routeur, et elle décide elle-même
 * de ne pas s'afficher là où elle n'a rien à faire :
 *
 *   · écrans de connexion, d'inscription, de mot de passe et pages légales :
 *     on ne distrait pas quelqu'un qui est en train de saisir ses identifiants ;
 *   · espace d'administration : la priorité est aux chiffres et aux alertes ;
 *   · laboratoire du stade : c'est un banc d'essai, il reste nu.
 *
 * ===========================================================================
 * ELLE NE CHARGE RIEN TOUTE SEULE
 * ===========================================================================
 * Les messages viennent de `useAnnonces` — exactement la même table et la même
 * règle de jour que le bandeau du header. Aucune requête nouvelle, aucun accès
 * élargi.
 */

import { useLocation } from 'react-router-dom';
import BandeAnnonces from './BandeAnnonces';
import { useAnnonces } from '../hooks/useAnnonces';

/** Routes où la bande n'apparaît pas. */
const ROUTES_SANS_BANDE = [
  /^\/login/,
  /^\/register/,
  /^\/forgot-password/,
  /^\/reset-password/,
  /^\/auth\//,
  /^\/cgu/,
  /^\/confidentialite/,
  /^\/admin/,
  /^\/stadium-lab/,
  /^\/stade/,
];

export default function BandeAnnoncesGlobale() {
  const { pathname } = useLocation();
  const messages = useAnnonces();
  const actif = !ROUTES_SANS_BANDE.some((r) => r.test(pathname));

  return <BandeAnnonces messages={messages} actif={actif} />;
}
