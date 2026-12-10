/**
 * StadiumAnnonces — le bandeau défilant, juste sous les onglets du header.
 *
 * ===========================================================================
 * POURQUOI UN COMPOSANT SÉPARÉ, ET PAS UNE COPIE
 * ===========================================================================
 * Ce bandeau existait déjà : `components/MenuMarquee.jsx`, affiché par
 * `PageShell` en haut des pages intérieures. Il lit la table `announcements`
 * (type `marquee`), filtrée par `display_days` — l'administrateur choisit donc
 * les jours où chaque message défile, depuis sa page de gestion. Rien n'est
 * écrit en dur ici.
 *
 * L'accueil du stade n'utilise PAS `PageShell` : il n'avait donc pas ce
 * bandeau. On réutilise la MÊME source (la table), avec la MÊME règle de jour.
 *
 * Si la base ne répond pas (hors ligne, RLS, table absente), le message du jour
 * de secours s'affiche : le bandeau n'est jamais vide.
 */

import { memo, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import '../../styles/annonces.css';

/** 1 = lundi … 7 = dimanche (convention ISO, comme Postgres). */
const jourIso = () => {
  const d = new Date().getDay(); // 0 = dimanche
  return d === 0 ? 7 : d;
};

/**
 * Messages de secours — les mêmes que `MenuMarquee`, pour que l'accueil et les
 * pages intérieures ne racontent jamais deux choses différentes.
 */
const MESSAGES_PAR_DEFAUT = {
  1: "C'est lundi : démarre la semaine avec un bonus de 100 % sur ta recharge et augmente tes chances de gains.",
  2: "Mardi : chaque match compte, dépose aujourd'hui et garde une longueur d'avance.",
  3: "Mercredi, c'est jour de bonus : recharge maintenant et profite de 100 % offerts sur ton dépôt.",
  4: "Jeudi : une petite recharge, un grand pas vers ton prochain gain.",
  5: "Vendredi : le week-end commence fort, recharge avec 100 % de bonus pour attaquer les matchs.",
  6: "Samedi : les gros matchs sont là, sois prêt avec un compte rechargé.",
  7: "Dimanche : termine la semaine en tête, recharge et vise le gain.",
};

function StadiumAnnonces() {
  const [messages, setMessages] = useState(() => [MESSAGES_PAR_DEFAUT[jourIso()]]);
  const [reduit, setReduit] = useState(false);

  // Préférence d'accessibilité : au lieu d'un défilement continu, le message
  // change en fondu. Un bandeau qui traverse l'écran en boucle est
  // insupportable pour qui a demandé moins d'animation.
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduit(mq.matches);
    const surChangement = (e) => setReduit(e.matches);
    mq.addEventListener('change', surChangement);
    return () => mq.removeEventListener('change', surChangement);
  }, []);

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
      // (`display_days` NULL) : seconde requête, comme dans MenuMarquee.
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

      const textes = [...(data || []), ...tousLesJours]
        .map((a) => a.content)
        .filter(Boolean);
      setMessages(textes.length ? textes : [MESSAGES_PAR_DEFAUT[jour]]);
    };

    charger().catch(() => {
      if (!annule) setMessages([MESSAGES_PAR_DEFAUT[jourIso()]]);
    });

    return () => {
      annule = true;
    };
  }, []);

  // Deux copies : quand la première sort de l'écran, la seconde prend le relais
  // sans trou visible.
  const boucle = messages.length ? [...messages, ...messages] : [];
  const duree = Math.max(messages.length, 1) * 9;

  return (
    <div className="sd-annonces" role="marquee" aria-label="Annonces du jour">
      <div
        className={`sd-annonces-piste${reduit ? ' sd-annonces-piste--fige' : ''}`}
        style={{ '--sd-annonces-duree': `${duree}s` }}
      >
        {boucle.map((texte, i) => (
          <span
            key={`${i}-${texte.slice(0, 12)}`}
            className="sd-annonces-item"
            aria-hidden={i >= messages.length}
          >
            <svg className="sd-annonces-etoile" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
              <path d="M10 1l2.4 5.3 5.6.6-4.2 3.9 1.2 5.6L10 13.7 5 16.4l1.2-5.6L2 6.9l5.6-.6L10 1z" />
            </svg>
            {texte}
            <span className="sd-annonces-puce" aria-hidden="true">•</span>
          </span>
        ))}
      </div>
    </div>
  );
}

export default memo(StadiumAnnonces);
