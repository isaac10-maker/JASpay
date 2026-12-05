/**
 * Validation des etapes des parcours de depot et de retrait.
 *
 * POURQUOI CE MODULE
 * -----------------------------------------------------------------------------
 * Le bouton « Suivant » faisait `goToStep(currentStepIndex + 1)` sans aucune
 * verification. Toutes les regles existaient, mais UNIQUEMENT dans
 * `handleSubmit`, c'est-a-dire a la derniere etape. Consequences observees :
 *
 *   - on pouvait atteindre l'etape 4 sans bookmaker, et l'etape 5 sans
 *     operateur ;
 *   - l'etape 4 declenchait `loadPaymentMethods` sur un bookmaker vide, donc
 *     une requete reseau inutile qui revenait sans resultat ;
 *   - l'utilisateur ne decouvrait ce qui manquait qu'apres avoir rempli six
 *     ecrans ;
 *   - une transaction incomplete pouvait etre soumise a l'Edge, qui la
 *     refusait — le refus arrivait trop tard.
 *
 * Ce module rend les regles *par etape*, donc verifiables AVANT d'avancer.
 * Les regles metier sont reprises de `handleSubmit` : rien n'est invente, rien
 * n'est duplique a l'identique dans deux fichiers.
 *
 * Ce module est PUR : aucune dependance React, aucun acces reseau. Il est donc
 * testable directement par Node (voir stepValidation.test.mjs).
 */

import { attendUnMontant, montantEnFrancs } from './ussd.js';
import { montantValide } from './numericInput.js';

/** Identifiants de l'ordre de depot. Miroir de STEPS dans Deposit.jsx. */
export const ETAPES_DEPOT = [
  'bookmaker',
  'account',
  'amount',
  'operator',
  'phone',
  'summary',
  'confirmation',
];

/** Identifiants de l'ordre de retrait. Miroir exact de STEPS dans Withdraw.jsx. */
export const ETAPES_RETRAIT = [
  'bookmaker',
  'account',
  'amount',
  'operator',
  'phone',
  'retrait_especes',
  'summary',
  'confirmation',
];

/**
 * Valide une etape et retourne le premier probleme rencontre.
 *
 * @param {object} params
 * @param {string} params.etape           identifiant de l'etape courante
 * @param {object} params.form            etat du formulaire
 * @param {object} params.contexte
 *   - bookmakers          liste des bookmakers disponibles
 *   - paymentMethods      methodes chargees pour le bookmaker courant
 *   - methodsLoading      chargement des methodes en cours
 *   - preuveRequise       la preuve de paiement est-elle exigee
 *   - regleInconnue       la regle de preuve n'a pas pu etre verifiee
 *   - sens                'deposit' ou 'withdrawal'
 * @returns {{champ: string, message: string}|null} null si l'etape est valide
 */
export function validerEtape(etape, form, contexte = {}) {
  const {
    bookmakers = [],
    paymentMethods = [],
    methodsLoading = false,
    preuveRequise = false,
    regleInconnue = false,
  } = contexte;

  switch (etape) {
    case 'bookmaker': {
      if (!form.bookmaker_id) {
        return { champ: 'bookmaker_id', message: 'Veuillez choisir un bookmaker.' };
      }
      // La selection doit correspondre a un bookmaker REEL de la liste : un
      // identifiant fabrique ne doit pas ouvrir la suite du parcours.
      if (bookmakers.length > 0 && !bookmakers.some((b) => b.id === form.bookmaker_id)) {
        return {
          champ: 'bookmaker_id',
          message: 'Le bookmaker sélectionné n’est plus disponible. Choisissez-en un autre.',
        };
      }
      return null;
    }

    case 'account': {
      if (!form.bookmaker_id) {
        return { champ: 'bookmaker_id', message: 'Veuillez choisir un bookmaker.' };
      }
      const compte = String(form.bookmaker_account_id || '').trim();
      if (!compte) {
        return {
          champ: 'bookmaker_account_id',
          message: 'Veuillez renseigner votre identifiant bookmaker.',
        };
      }
      // Un identifiant de compte bookmaker n'est jamais un caractere isole :
      // deux caracteres est un minimum raisonnable pour eviter une saisie
      // accidentelle, sans imposer un format qui n'existe pas.
      if (compte.length < 2) {
        return {
          champ: 'bookmaker_account_id',
          message: 'Cet identifiant bookmaker semble trop court. Vérifiez votre saisie.',
        };
      }
      return null;
    }

    case 'amount': {
      const brut = String(form.amount ?? '').trim();
      if (brut === '') {
        return { champ: 'amount', message: 'Saisissez un montant valide.' };
      }
      // `montantValide` applique deja : entier ou 2 decimales, strictement
      // positif, et aucune lettre. Les lettres sont filtrees a la saisie, mais
      // une valeur peut arriver par un autre chemin (etat restaure, test).
      if (!montantValide(brut)) {
        return {
          champ: 'amount',
          message: 'Saisissez un montant valide, en chiffres uniquement.',
        };
      }
      // Bornes reelles de la methode : l'utilisateur ne doit pas decouvrir au
      // dernier ecran que son montant est hors limites.
      const methodes = paymentMethods || [];
      if (methodes.length > 0) {
        const mins = methodes.map((m) => Number(m.min_amount) || 0).filter((n) => n > 0);
        const maxs = methodes.map((m) => Number(m.max_amount) || 0).filter((n) => n > 0);
        const valeur = Number(brut);
        const min = mins.length ? Math.min(...mins) : null;
        const max = maxs.length ? Math.max(...maxs) : null;
        if (min !== null && valeur < min) {
          return {
            champ: 'amount',
            message: `Le montant minimum est de ${min.toLocaleString('fr-FR')} XOF.`,
          };
        }
        if (max !== null && valeur > max) {
          return {
            champ: 'amount',
            message: `Le montant maximum est de ${max.toLocaleString('fr-FR')} XOF.`,
          };
        }
      }
      return null;
    }

    case 'operator': {
      if (!form.bookmaker_id) {
        return { champ: 'bookmaker_id', message: 'Veuillez choisir un bookmaker.' };
      }
      // Pendant le chargement, l'etape n'est pas validable : valider sur une
      // liste vide reviendrait a refuser un choix qui n'a pas encore ete
      // propose.
      if (methodsLoading) {
        return {
          champ: 'payment_provider_id',
          message: 'Les opérateurs sont en cours de chargement. Patientez un instant.',
        };
      }
      if (!form.payment_provider_id) {
        return {
          champ: 'payment_provider_id',
          message: 'Veuillez sélectionner un opérateur Mobile Money.',
        };
      }
      // L'operateur doit exister dans les methodes REELLEMENT proposees pour
      // ce bookmaker et ce sens : c'est la verification de compatibilite.
      const ids = (paymentMethods || []).map((m) => m?.provider?.id || m?.provider_id);
      if (!ids.includes(form.payment_provider_id)) {
        return {
          champ: 'payment_provider_id',
          message:
            'Cet opérateur n’est pas disponible pour ce bookmaker. Choisissez-en un autre.',
        };
      }
      if (regleInconnue) {
        return {
          champ: 'payment_provider_id',
          message:
            'Les conditions de paiement de cet opérateur n’ont pas pu être vérifiées. Rechargez la page.',
        };
      }
      return null;
    }

    case 'phone': {
      const numero = String(form.phone_number || '').trim();
      if (!numero) {
        return {
          champ: 'phone_number',
          message: 'Veuillez renseigner votre numéro de téléphone.',
        };
      }
      // Chiffres, espaces, `+` et tirets sont tolerés a la saisie, mais le
      // numero doit contenir assez de chiffres pour etre un vrai numero.
      const chiffres = numero.replace(/[^0-9]/g, '');
      if (chiffres.length < 8) {
        return {
          champ: 'phone_number',
          message: 'Ce numéro de téléphone semble incomplet. Vérifiez votre saisie.',
        };
      }
      return null;
    }

    // Ville et point de retrait sont deux champs d'UNE MEME etape dans
    // Withdraw.jsx (« Retrait en especes »). Les traiter comme deux etapes
    // distinctes ferait diverger ce module du parcours reel.
    case 'retrait_especes': {
      const ville = String(form.withdrawal_city || '').trim();
      if (!ville) {
        return {
          champ: 'withdrawal_city',
          message: 'Veuillez indiquer la ville de retrait.',
        };
      }
      if (ville.length < 2) {
        return { champ: 'withdrawal_city', message: 'Le nom de la ville semble trop court.' };
      }
      const point = String(form.withdrawal_point || '').trim();
      if (!point) {
        return {
          champ: 'withdrawal_point',
          message: 'Veuillez indiquer le point de retrait.',
        };
      }
      if (point.length < 2) {
        return { champ: 'withdrawal_point', message: 'Le point de retrait semble trop court.' };
      }
      return null;
    }

    case 'summary': {
      // La preuve de paiement n'est exigee que si la regle le dit. Tant que
      // la regle est inconnue, on ne peut pas affirmer qu'aucune preuve n'est
      // requise : on refuse.
      if (regleInconnue) {
        return {
          champ: 'payment_proof_path',
          message:
            'Les conditions de paiement n’ont pas pu être vérifiées. Rechargez la page avant de continuer.',
        };
      }
      if (preuveRequise && !form.payment_proof_path) {
        return {
          champ: 'payment_proof_path',
          message:
            'Cet opérateur exige la capture du reçu : sans elle, la transaction peut être annulée.',
        };
      }
      // Une instruction qui attend un montant ne peut pas etre affichee tant
      // que le montant n'est pas substitue : c'est le dernier garde-fou avant
      // la creation de la transaction.
      if (attendUnMontant(form.instruction_ussd_code) && montantEnFrancs(form.amount) === null) {
        return {
          champ: 'amount',
          message: 'Le montant de l’opération est nécessaire pour composer la syntaxe de paiement.',
        };
      }
      return null;
    }

    default:
      // Etapes sans regle (confirmation) : rien a valider.
      return null;
  }
}

/**
 * Etapes deja franchies, donc accessibles en retour.
 *
 * Un retour en arriere est toujours autorise vers une etape DEJA validée ;
 * une etape future ne l'est jamais. C'est ce qui empeche de sauter le parcours
 * tout en conservant un retour souple.
 *
 * @param {number} indexCourant
 * @param {number} indexMaxAtteint  plus haut index reellement atteint
 * @returns {(index: number) => boolean}
 */
export function peutAllerA(indexCourant, indexMaxAtteint) {
  return (index) => index <= indexCourant || index <= indexMaxAtteint;
}

/**
 * Champs dependants a reinitialiser quand une donnee amont change.
 *
 * Changer de bookmaker invalide l'operateur (il n'est pas forcement propose
 * par le nouveau bookmaker) et la reference de transaction deja generee.
 * Les autres champs — compte, montant, telephone — restent valables : les
 * effacer obligerait l'utilisateur a tout ressaisir sans raison.
 *
 * @param {object} form
 * @param {string} champModifie
 * @returns {object} le formulaire corrige
 */
export function invaliderDependants(form, champModifie) {
  if (champModifie === 'bookmaker_id') {
    return {
      ...form,
      payment_provider_id: '',
      transaction_reference: '',
      payment_proof_path: '',
    };
  }
  if (champModifie === 'payment_provider_id') {
    // La preuve est liee a l'operateur : changer d'operateur invalide la preuve.
    return { ...form, payment_proof_path: '' };
  }
  return form;
}
