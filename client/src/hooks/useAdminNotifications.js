/**
 * useAdminNotifications — notifications administratives persistantes.
 *
 * ARCHITECTURE (option B, retenue)
 * -----------------------------------------------------------------------------
 * Les notifications ne sont PAS derivees de `public.transactions`. Elles vivent
 * dans `public.admin_notifications`, chaque ligne adressee a UN destinataire.
 *
 * Pourquoi : Realtime applique la politique SELECT de l'abonne. Sur
 * `transactions`, la seule politique est `auth.uid() = user_id` : aucun
 * administrateur ne peut lire les transactions des autres, donc n'en recevrait
 * aucun evenement. Elargir cette politique aurait donne a tout administrateur
 * la lecture de TOUTES les transactions via l'API REST — disproportionne pour
 * faire fonctionner une cloche.
 *
 * Ici, la politique est `recipient_user_id = auth.uid()` : chacun ne voit que
 * ce qui lui est adresse. Les droits sur `transactions` restent inchanges.
 *
 * LECTURE + TEMPS REEL, PAS L'UN OU L'AUTRE
 * -----------------------------------------------------------------------------
 * Au montage, on LIT les notifications deja en base. C'est ce qui fait qu'une
 * notification emise pendant que l'administrateur etait absent n'est jamais
 * perdue : elle reste en base, et il la retrouve en revenant.
 * Ensuite, Realtime ajoute les nouvelles sans rechargement.
 *
 * La base est la source de verite. Un evenement Realtime manque ne fait
 * disparaitre aucune notification : la liste vient de la lecture.
 *
 * MARQUAGE COMME LU
 * -----------------------------------------------------------------------------
 * `lire(id)` met `read_at` a maintenant sur SA ligne. La politique UPDATE
 * n'autorise que ses propres lignes, et la base refuse silencieusement les
 * autres (0 ligne affectee).
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';

const LIMITE = 20;

export function useAdminNotifications({ userId, actif = false }) {
  const [notifications, setNotifications] = useState([]);
  const [chargement, setChargement] = useState(false);
  const [erreur, setErreur] = useState('');
  const canalRef = useRef(null);
  const actifRef = useRef(true);

  const charger = useCallback(async () => {
    if (!userId) return;
    setChargement(true);
    setErreur('');
    try {
      const { data, error } = await supabase
        .from('admin_notifications')
        .select(
          'id, transaction_id, event_type, title, body, reference, amount, currency, transaction_type, created_at, read_at'
        )
        .order('created_at', { ascending: false })
        .limit(LIMITE);

      if (error) throw error;
      setNotifications(data || []);
    } catch (err) {
      setErreur(err.message || 'Impossible de charger les notifications.');
    } finally {
      setChargement(false);
    }
  }, [userId]);

  // Lecture initiale : recupere ce qui a ete emis pendant l'absence.
  useEffect(() => {
    if (!actif || !userId) return;
    charger();
  }, [actif, userId, charger]);

  // Abonnement Realtime : uniquement les notifications du destinataire courant.
  useEffect(() => {
    actifRef.current = true;
    if (!actif || !userId) return undefined;

    if (canalRef.current) {
      supabase.removeChannel(canalRef.current);
      canalRef.current = null;
    }

    const canal = supabase
      .channel(`admin_notifications:${userId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'admin_notifications',
          // Filtre serveur : on ne recoit que SES notifications. La RLS
          // s'applique de toute facon, c'est une ceinture supplementaire.
          filter: `recipient_user_id=eq.${userId}`,
        },
        (payload) => {
          const n = payload.new;
          if (!n || !n.id || !actifRef.current) return;
          setNotifications((prev) => {
            if (prev.some((x) => x.id === n.id)) return prev; // anti-doublon
            return [n, ...prev].slice(0, LIMITE);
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
  }, [actif, userId]);

  /** Marque une notification comme lue (sa propre ligne uniquement). */
  const lire = useCallback(async (id) => {
    // Mise a jour optimiste : l'interface reste reactive.
    setNotifications((prev) =>
      prev.map((n) => (n.id === id && !n.read_at ? { ...n, read_at: new Date().toISOString() } : n))
    );
    try {
      await supabase.from('admin_notifications').update({ read_at: new Date().toISOString() }).eq('id', id);
    } catch {
      // En cas d'echec, la prochaine lecture retablira l'etat reel.
      charger();
    }
  }, [charger]);

  /** Marque toutes les notifications visibles comme lues. */
  const toutLire = useCallback(async () => {
    const nonLues = notifications.filter((n) => !n.read_at).map((n) => n.id);
    if (!nonLues.length) return;
    const maintenant = new Date().toISOString();
    setNotifications((prev) => prev.map((n) => (n.read_at ? n : { ...n, read_at: maintenant })));
    try {
      await supabase.from('admin_notifications').update({ read_at: maintenant }).in('id', nonLues);
    } catch {
      charger();
    }
  }, [notifications, charger]);

  const nonLues = notifications.filter((n) => !n.read_at).length;

  return { notifications, nonLues, chargement, erreur, lire, toutLire, recharger: charger };
}
