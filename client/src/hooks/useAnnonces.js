/**
 * useAnnonces — les messages du jour, en un seul endroit.
 *
 * ===========================================================================
 * UNE SEULE SOURCE POUR TOUS LES BANDEAUX
 * ===========================================================================
 * Le bandeau fin sous le header et la bande du coin lisent la MÊME table
 * (`announcements`, type `marquee`), filtrée par les jours choisis par
 * l'administrateur. Deux bandeaux sur le même écran ne peuvent donc jamais
 * raconter deux choses différentes, et il n'y a qu'une requête pour les deux.
 *
 * En cas d'indisponibilité (hors ligne, RLS, table absente), le message du
 * jour de secours s'affiche : un bandeau n'est jamais vide.
 */

import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

/** 1 = lundi … 7 = dimanche (convention ISO, comme Postgres). */
export const jourIso = () => {
  const d = new Date().getDay(); // 0 = dimanche
  return d === 0 ? 7 : d;
};

export const MESSAGES_PAR_DEFAUT = {
  1: "C'est lundi : démarre la semaine avec un bonus de 100 % sur ta recharge et augmente tes chances de gains.",
  2: "Mardi : chaque match compte, dépose aujourd'hui et garde une longueur d'avance.",
  3: "Mercredi, c'est jour de bonus : recharge maintenant et profite de 100 % offerts sur ton dépôt.",
  4: "Jeudi : une petite recharge, un grand pas vers ton prochain gain.",
  5: "Vendredi : le week-end commence fort, recharge avec 100 % de bonus pour attaquer les matchs.",
  6: "Samedi : les gros matchs sont là, sois prêt avec un compte rechargé.",
  7: "Dimanche : termine la semaine en tête, recharge et vise le gain.",
};

export function useAnnonces() {
  const [messages, setMessages] = useState(() => [MESSAGES_PAR_DEFAUT[jourIso()]]);

  useEffect(() => {
    let annule = false;

    const charger = async () => {
      const jour = jourIso();
      const { data, error } = await supabase
        .from('announcements')
        .select('id, content, display_days')
        .eq('type', 'marquee')
        .eq('is_active', true)
        .contains('display_days', [jour]);

      // `contains` ne remonte pas les annonces valables tous les jours
      // (`display_days` NULL) : seconde requête, comme avant.
      let tousLesJours = [];
      if (!error) {
        const rep = await supabase
          .from('announcements')
          .select('id, content, display_days')
          .eq('type', 'marquee')
          .eq('is_active', true)
          .is('display_days', null);
        tousLesJours = rep.data || [];
      }
      if (annule) return;

      const textes = [...(data || []), ...tousLesJours].map((a) => a.content).filter(Boolean);
      setMessages(textes.length ? textes : [MESSAGES_PAR_DEFAUT[jour]]);
    };

    charger().catch(() => {
      if (!annule) setMessages([MESSAGES_PAR_DEFAUT[jourIso()]]);
    });

    return () => {
      annule = true;
    };
  }, []);

  return messages;
}

export default useAnnonces;
