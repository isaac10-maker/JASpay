/**
 * useTransactionNotifications — notifications temps reel des transactions.
 *
 * POURQUOI CE HOOK
 * -----------------------------------------------------------------------------
 * Avant, l'administration ne savait rien des nouvelles demandes : il fallait
 * recharger la page. Un agent qui regardait ailleurs ne voyait une demande
 * qu'en rafraichissant `/admin/transactions` a la main.
 *
 * Deux usages, un seul mecanisme :
 *   - `portee: 'admin'` : l'administrateur est averti des NOUVELLES demandes
 *     (INSERT) et des changements de statut (UPDATE) de toutes les
 *     transactions qu'il a le droit de voir.
 *   - `portee: 'utilisateur'` : l'utilisateur est averti des changements de
 *     statut de SES transactions.
 *
 * REGLES DE SECURITE, TENUES PAR CONSTRUCTION
 * -----------------------------------------------------------------------------
 * 1. Le hook ne desactive ni n'affaiblit AUCUNE politique RLS. Il s'appuie sur
 *    la session existante du client Supabase : Supabase Realtime applique les
 *    politiques de SELECT de l'utilisateur connecte. Un utilisateur ne peut
 *    donc pas recevoir d'evenement auquel il n'a pas droit — ce n'est pas une
 *    precaution du hook, c'est le fonctionnement de Realtime.
 * 2. Cote administrateur, un filtre explicite `assigned_agent_id` est applique
 *    aux AGENTS (ils ne suivent que leurs operations assignees), et aucun
 *    filtre n'est pose pour admin/super_admin. La liste de reference reste
 *    neanmoins la base : un evenement manque ne retire jamais une ligne.
 * 3. Aucune donnee de notification n'est ecrite dans un stockage durable.
 *
 * ANTI-DOUBLONS ET ANTI-FAUX POSITIFS
 * -----------------------------------------------------------------------------
 * - `vus` : ensemble des identifiants deja notifies. Le meme evenement recu
 *   deux fois (reconnexion, rejeu) n'est notifie qu'une fois.
 * - L'instant de montage est retenu : un evenement anterieur n'est jamais
 *   notifie. Cela evite la rafale de notifications pour les transactions
 *   anciennes au rechargement de la page.
 * - Le canal est unique et nomme : React StrictMode monte les effets deux fois
 *   en developpement, et sans cette precaution on ouvrirait deux abonnements.
 *
 * NETTOYAGE
 * -----------------------------------------------------------------------------
 * `clear()` est appele au demontage, et explicitement a la deconnexion par
 * l'appelant. Un abonnement ne survit pas au composant qui l'a ouvert.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';

const DUREE_TOAST_MS = 8000;

/**
 * @param {object} options
 * @param {'admin'|'utilisateur'|null} options.portee   qui ecoute
 * @param {string|null} options.userId    identifiant de l'utilisateur connecte
 * @param {boolean} options.estAgentSeul  true si l'utilisateur est agent sans
 *   role administrateur : il ne suit alors que ses operations assignees
 * @returns {{notifications: Array, retirer: Function, compteur: number,
 *            dernieres: Array, reinitialiserCompteur: Function}}
 */
/** Compteur de canaux : un numéro par instance de hook, jamais réutilisé. */
let compteurAbonnements = 0;

export function useTransactionNotifications({ portee, userId, estAgentSeul = false }) {
  const [notifications, setNotifications] = useState([]);
  const [compteur, setCompteur] = useState(0);

  // Identifiants deja vus : evite les doublons d'evenements.
  const vus = useRef(new Set());
  // Instant du montage : ignore tout evenement anterieur.
  const monteA = useRef(Date.now());
  const canalRef = useRef(null);
  /* Identifiant d'abonnement unique.

     Supabase déduplique les canaux PAR NOM : `supabase.channel('transactions:utilisateur:42')`
     appelé deux fois renvoie LA MÊME instance. Ce hook est maintenant monté deux fois en
     même temps (le header mobile et l'accueil écoutent tous deux les retours d'opération) :
     le second appel tombait sur le canal déjà abonné et `.on()` levait
     « cannot add postgres_changes callbacks after subscribe() », ce qui faisait tomber
     tout l'arbre React.

     On suffixe donc le nom avec un compteur propre au hook. La portée et les filtres
     restent identiques — c'est toujours la même table, les mêmes politiques RLS, aucune
     donnée supplémentaire n'est exposée. */
  const instanceRef = useRef(null);
  if (instanceRef.current === null) {
    instanceRef.current = ++compteurAbonnements;
  }
  // Compteur de re-rendu : permet d'ignorer les reponses tardives apres
  // demontage, sans provoquer de mise a jour sur composant demonte.
  const actifRef = useRef(true);

  const retirer = useCallback((id) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const reinitialiserCompteur = useCallback(() => setCompteur(0), []);

  const ajouter = useCallback((notif) => {
    if (!actifRef.current) return;
    if (vus.current.has(notif.id)) return;
    vus.current.add(notif.id);
    setNotifications((prev) => [...prev.slice(-9), notif]);
    setCompteur((c) => c + 1);

    // Retrait automatique : une notification n'est pas un journal.
    setTimeout(() => {
      if (actifRef.current) retirer(notif.id);
    }, DUREE_TOAST_MS);
  }, [retirer]);

  useEffect(() => {
    actifRef.current = true;
    if (!portee || !userId) return undefined;

    // Un canal par instance, par portee et par utilisateur : jamais partage
    // entre deux sessions, jamais deux abonnements concurrents sur le meme nom.
    const nomCanal = `transactions:${portee}:${userId}:${instanceRef.current}`;

    // Eviter un double abonnement (StrictMode, remontage rapide).
    if (canalRef.current) {
      supabase.removeChannel(canalRef.current);
      canalRef.current = null;
    }

    const canal = supabase.channel(nomCanal, {
      config: { broadcast: { self: false } },
    });

    canal.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'transactions' },
      (payload) => {
        const ligne = payload.new || payload.old;
        if (!ligne || !ligne.id) return;

        // Cote utilisateur, on ne notifie que ses propres transactions. RLS
        // fait deja ce filtrage ; cette verification est une ceinture en plus,
        // pas la protection principale.
        if (portee === 'utilisateur' && ligne.user_id && ligne.user_id !== userId) return;
        // Un agent ne suit que ce qui lui est assigne.
        if (portee === 'admin' && estAgentSeul) {
          if (ligne.assigned_agent_id !== userId) return;
        }

        const horodatage = ligne.created_at ? Date.parse(ligne.created_at) : null;
        // Evenement anterieur au montage : on l'ignore.
        if (horodatage !== null && horodatage < monteA.current - 2000) return;

        const montant = Number(ligne.amount || 0);
        const devise = ligne.currency || 'XOF';
        const montantTexte = `${montant.toLocaleString('fr-FR')} ${devise}`;
        const estDepot = ligne.transaction_type === 'deposit';
        const typeTexte = estDepot ? 'dépôt' : 'retrait';

        if (portee === 'admin') {
          if (payload.eventType === 'INSERT') {
            ajouter({
              id: `n-${ligne.id}`,
              ton: 'info',
              titre: `Nouveau ${typeTexte} reçu`,
              texte: `${montantTexte} — ${ligne.transaction_reference || ''}`,
              lien: '/admin/transactions',
              creeA: Date.now(),
            });
          } else if (payload.eventType === 'UPDATE') {
            const libelle = {
              processing: 'en cours de traitement',
              completed: 'validé',
              rejected: 'refusé',
              cancelled: 'annulé',
            }[ligne.status];
            if (libelle) {
              ajouter({
                id: `n-${ligne.id}-${ligne.status}`,
                ton: ligne.status === 'rejected' ? 'erreur' : 'succes',
                titre: `${estDepot ? 'Dépôt' : 'Retrait'} ${libelle}`,
                texte: `${montantTexte} — ${ligne.transaction_reference || ''}`,
                lien: '/admin/transactions',
                creeA: Date.now(),
              });
            }
          }
          return;
        }

        // Portee utilisateur : seuls les changements de statut interessent.
        if (payload.eventType !== 'UPDATE') return;
        const messages = {
          processing: `Votre ${typeTexte} est en cours de traitement.`,
          completed: `Votre ${typeTexte} a été validé.`,
          rejected: `Votre ${typeTexte} a été refusé.`,
          cancelled: `Votre ${typeTexte} a été annulé.`,
        };
        const message = messages[ligne.status];
        if (!message) return;

        ajouter({
          id: `n-${ligne.id}-${ligne.status}`,
          ton: ligne.status === 'rejected' ? 'erreur' : ligne.status === 'completed' ? 'succes' : 'info',
          titre: message,
          texte: `${montantTexte} — ${ligne.transaction_reference || ''}`,
          lien: '/transactions',
          creeA: Date.now(),
        });
      }
    );

    canal.subscribe();
    canalRef.current = canal;

    return () => {
      actifRef.current = false;
      if (canalRef.current) {
        supabase.removeChannel(canalRef.current);
        canalRef.current = null;
      }
    };
  }, [portee, userId, estAgentSeul, ajouter]);

  // Les notifications les plus recentes, pour le compteur et l'affichage.
  const dernieres = notifications.slice(-5).reverse();

  return { notifications, dernieres, compteur, retirer, reinitialiserCompteur };
}
