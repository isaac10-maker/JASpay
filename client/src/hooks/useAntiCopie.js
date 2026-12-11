/**
 * useAntiCopie — empêche la copie du texte affiché.
 *
 * ===========================================================================
 * CE QU'IL COUPE, ET CE QU'IL NE COUPE PAS
 * ===========================================================================
 * Coupé :
 *   · Ctrl+C / Cmd+C, Ctrl+X / Cmd+X, Ctrl+A / Cmd+A hors champ de saisie ;
 *   · le glisser-déposer d'un texte sélectionné.
 *
 * LE CLIC DROIT, LUI, EST CONSERVÉ. Il avait été bloqué dans un premier temps,
 * au motif qu'il sert à « Copier » — mais c'était une erreur : le menu
 * contextuel sert aussi à ouvrir un lien dans un nouvel onglet, à recharger, à
 * revenir en arrière ou à zoomer. Le supprimer abîmait la navigation sans rien
 * protéger de plus : comme aucun texte n'est sélectionnable (`user-select: none`
 * dans `index.css`), l'entrée « Copier » du menu est de toute façon inopérante
 * hors des champs de saisie.
 *
 * PAS coupé, volontairement :
 *   · la saisie dans les champs (dépôt, retrait, numéros, connexion) : on doit
 *     pouvoir coller un identifiant de compte bookmaker ou un numéro ;
 *   · les gestionnaires de mots de passe, qui passent par les champs ;
 *   · la sélection dans un champ, un `<textarea>` ou un élément `contenteditable`.
 *
 * Défense en profondeur : `user-select: none` dans `index.css` empêche déjà la
 * sélection, ce hook ferme les raccourcis clavier qui contourneraient la souris.
 * Aucun de ces deux garde-fous n'est une sécurité — le texte reste dans le
 * document — c'est une question de propreté de l'interface.
 */

import { useEffect } from 'react';

/** Un élément où la saisie et la copie doivent rester possibles. */
function estChampSaisie(el) {
  if (!el) return false;
  const balise = el.tagName;
  return (
    balise === 'INPUT' ||
    balise === 'TEXTAREA' ||
    balise === 'SELECT' ||
    el.isContentEditable === true ||
    (typeof el.closest === 'function' && el.closest('[contenteditable="true"], .selectable') !== null)
  );
}

export function useAntiCopie() {
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;

    const surTouche = (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const touche = e.key.toLowerCase();
      if (touche !== 'c' && touche !== 'x' && touche !== 'a') return;
      // Dans un champ, on ne touche à rien.
      if (estChampSaisie(e.target) || estChampSaisie(document.activeElement)) return;
      e.preventDefault();
    };

    // Le glisser-déposer d'une sélection est une autre façon de sortir le texte.
    const surGlisser = (e) => {
      if (estChampSaisie(e.target)) return;
      e.preventDefault();
    };

    document.addEventListener('keydown', surTouche);
    document.addEventListener('dragstart', surGlisser);

    return () => {
      document.removeEventListener('keydown', surTouche);
      document.removeEventListener('dragstart', surGlisser);
    };
  }, []);
}

export default useAntiCopie;
