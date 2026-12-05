import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import {
  attendUnMontant,
  codeSansLitteral,
  formaterMontant,
  resoudreMontant,
} from '../utils/ussd';

/**
 * PaymentInstruction — charte de paiement Mobile Money.
 *
 * Affiche la syntaxe USSD que l'utilisateur doit composer, avec un bouton qui
 * pré-remplit sa numérotation (`tel:`). Les valeurs viennent de la table
 * `payment_instructions` : aucune syntaxe n'est codée en dur dans le frontend,
 * donc un changement de numéro marchand ne demande pas de redéploiement.
 *
 * Deux cas de figure, volontairement traités différemment :
 *  - `requires_receipt = false` (Moov Money) : la syntaxe porte le numéro
 *    marchand, la somme est prélevée directement. L'utilisateur compose et
 *    valide lui-même ; la transaction est initiée par l'opérateur.
 *  - `requires_receipt = true` (Mixx by Yas) : le dépôt part vers un numéro
 *    marchand sans prélèvement automatique. Une personne malveillante pourrait
 *    annuler l'opération, donc une capture du reçu est exigée.
 *
 * Le gabarit peut contenir `{MONTANT}` : il est remplacé par la somme réelle
 * de l'opération. Tant que le montant n'est pas connu, on n'affiche pas un
 * code à trou — on explique quoi faire. Le littéral « MONTANT » ne doit
 * jamais apparaître à l'écran.
 */
export default function PaymentInstruction({
  providerId,
  direction = 'deposit',
  instruction: instructionFournie = null,
  montant = null,
  montantConnu = false,
}) {
  const [instructionChargee, setInstruction] = useState(null);
  const [chargement, setChargement] = useState(true);
  const [copie, setCopie] = useState(false);

  // L'instruction resolue par jaspay-config est prioritaire : c'est la source
  // unique de verite, elle tient compte du bookmaker et du sens de l'operation.
  // La lecture directe ci-dessous ne sert plus que de repli pour les pages qui
  // n'ont pas encore de configuration chargee.
  const instruction = instructionFournie || instructionChargee;

  useEffect(() => {
    let annule = false;
    if (instructionFournie) {
      setChargement(false);
      return undefined;
    }
    if (!providerId) {
      setInstruction(null);
      setChargement(false);
      return undefined;
    }

    (async () => {
      const { data } = await supabase
        .from('payment_instructions')
        .select('*')
        .eq('provider_id', providerId)
        .eq('direction', direction)
        .eq('is_active', true)
        .is('bookmaker_id', null)
        .maybeSingle();

      if (!annule) {
        setInstruction(data || null);
        setChargement(false);
      }
    })();

    return () => {
      annule = true;
    };
  }, [providerId, direction, instructionFournie]);

  // Resolution du gabarit, memoisee : le montant ne change pas pendant une
  // etape du parcours. On refuse tout code qui contiendrait encore le
  // litteral « MONTANT » : mieux vaut pas de code qu'une syntaxe fausse.
  const resolution = useMemo(() => {
    if (!instruction || !instruction.ussd_code) return null;
    const r = resoudreMontant(instruction.ussd_code, montant);
    if (r.code !== null && !codeSansLitteral(r.code)) {
      return { code: null, montant: null, raison: 'montant_invalide' };
    }
    return r;
  }, [instruction, montant]);

  if (chargement) return null;

  // Aucune instruction exploitable : on le dit, au lieu de disparaitre
  // silencieusement. Un bloc absent laissait l'utilisateur sans marche a
  // suivre, sans comprendre pourquoi.
  if (!instruction || !instruction.ussd_code) {
    return (
      <div className="mt-4 rounded-xl border border-amber-400/40 bg-amber-400/5 p-4">
        <p className="text-sm font-semibold text-amber-200">
          {direction === 'withdrawal' ? 'Consignes de retrait indisponibles' : 'Syntaxe de dépôt indisponible'}
        </p>
        <p className="text-xs text-gray-300 mt-1">
          Aucune consigne n&apos;est enregistrée pour cet opérateur. Ne composez aucun code
          de votre propre initiative : contactez le support avant d&apos;envoyer de l&apos;argent.
        </p>
      </div>
    );
  }

  // Le code affiche vient de la base, augmenté de la seule substitution du
  // montant. Aucun `*`, aucun `#`, aucun separateur n'est ajoute ou retire.
  // L'ancienne version concaténait le mot litteral « montant# » : un
  // utilisateur composait alors une syntaxe inexistante.
  if (!resolution || resolution.code === null) {
    const attendMontant = attendUnMontant(instruction.ussd_code);
    return (
      <div className="mt-4 rounded-xl border border-amber-400/40 bg-amber-400/5 p-4">
        <p className="text-sm font-semibold text-amber-200">
          {direction === 'withdrawal' ? 'Consignes de retrait indisponibles' : 'Syntaxe de dépôt indisponible'}
        </p>
        <p className="text-xs text-gray-300 mt-1">
          {attendMontant && !montantConnu
            ? 'Saisissez d’abord le montant de votre opération : la syntaxe en dépend.'
            : 'Le montant saisi n’est pas valide. Vérifiez-le, puis revenez à cette étape.'}
        </p>
      </div>
    );
  }

  const codeAffiche = resolution.code;
  const lienTel = `tel:${encodeURIComponent(codeAffiche)}`;

  // Verifie que le code se termine bien par le dieze attendu par les
  // composeurs USSD ; sinon on n'affiche pas de bouton d'appel trompeur.
  const codeComplet = codeAffiche.trim().endsWith('#');

  const copier = async () => {
    try {
      await navigator.clipboard.writeText(codeAffiche);
      setCopie(true);
      setTimeout(() => setCopie(false), 2000);
    } catch {
      setCopie(false);
    }
  };

  return (
    <div className="mt-4 rounded-xl border border-electric-500/30 bg-electric-500/5 p-4">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div>
          <p className="text-sm font-semibold text-white">
            {direction === 'withdrawal' ? 'Consignes de retrait' : 'Syntaxe de dépôt'}
          </p>
          <p className="text-xs text-gray-300 mt-0.5">
            {instruction.merchant_name ? `Marchand : ${instruction.merchant_name}` : 'Numéro marchand'}
            {instruction.merchant_number ? ` — ${instruction.merchant_number}` : ''}
          </p>
        </div>
      </div>

      {resolution.montant !== null && (
        <p className="text-xs text-gray-300 mb-2">
          Montant appliqué : <span className="font-semibold text-white">{formaterMontant(resolution.montant)}</span>
        </p>
      )}

      {/* `font-mono` + `tracking-wide` : les `*` et `#` doivent se distinguer
          sans ambiguite, c'est ce qui fait echouer une composition. */}
      <div className="rounded-lg bg-space-900/80 border border-white/10 px-3 py-2.5 mb-3">
        <code className="text-electric-300 text-sm break-all font-mono tracking-wide select-all">{codeAffiche}</code>
      </div>

      {!codeComplet && (
        <p className="mb-3 text-xs text-amber-300/90">
          Ce code ne se termine pas par « # » : vérifiez-le sur votre téléphone avant de
          valider. Aucun code n'est complété automatiquement.
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <a
          href={lienTel}
          className="btn-primary text-xs px-3 py-2 inline-flex items-center gap-2"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 5a2 2 0 0 1 2-2h2.6a1 1 0 0 1 1 .8l.8 3.6a1 1 0 0 1-.5 1.1L7.5 9.7a12 12 0 0 0 6.8 6.8l1.2-1.4a1 1 0 0 1 1.1-.5l3.6.8a1 1 0 0 1 .8 1V19a2 2 0 0 1-2 2h-1A15 15 0 0 1 3 6V5z" />
          </svg>
          Composer sur mon téléphone
        </a>
        <button type="button" onClick={copier} className="btn-secondary text-xs px-3 py-2">
          {copie ? 'Copié' : 'Copier le code'}
        </button>
      </div>

      {instruction.requires_receipt && (
        <p className="mt-3 text-xs text-amber-300/90 flex items-start gap-2">
          <svg className="w-4 h-4 shrink-0 mt-0.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01M10.3 3.9 2.6 17a2 2 0 0 0 1.7 3h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
          </svg>
          <span>
            Ce dépôt n'est pas prélevé automatiquement. Envoyez la somme au numéro marchand,
            puis joignez la capture du reçu à l'étape suivante : sans elle, la transaction
            peut être annulée et ne sera pas validée par un agent.
          </span>
        </p>
      )}

      {instruction.note && (
        <p className="mt-2 text-xs text-gray-400">{instruction.note}</p>
      )}
    </div>
  );
}
