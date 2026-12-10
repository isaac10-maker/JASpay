/**
 * useMobile — « suis-je sur un téléphone ou une tablette ? »
 *
 * Seuil unique, identique au CSS : **1024 px**. En dessous, l'expérience du
 * stade (plots, balle, caméra) est remplacée par la composition mobile ;
 * au-dessus, rien ne change.
 *
 * Le seuil regarde la LARGEUR, jamais l'orientation : une tablette en paysage
 * reste une tablette, et un ordinateur portable étroit reste un ordinateur.
 * (L'ancienne règle `orientation: portrait` faisait basculer un portable en
 * fenêtre haute — deux compositions pour un même écran.)
 */

import { useEffect, useState } from 'react';

export const SEUIL_MOBILE = 1024;

const requete = () => `(max-width: ${SEUIL_MOBILE - 1}px)`;

export function useMobile() {
  const [mobile, setMobile] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(requete()).matches : false
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia(requete());
    const maj = () => setMobile(mq.matches);
    maj();
    mq.addEventListener('change', maj);
    return () => mq.removeEventListener('change', maj);
  }, []);

  return mobile;
}

export default useMobile;
