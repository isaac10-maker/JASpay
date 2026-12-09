import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { invokeEdge } from '../lib/edgeFunctions';
import { usePaymentConfig } from '../hooks/usePaymentConfig';
import BackButton from '../components/BackButton';
import PageShell from '../components/PageShell';
import { bloquerTouchesNumeriques, nettoyerSaisieNumerique } from '../utils/numericInput';
import { invaliderDependants, peutAllerA, validerEtape } from '../utils/stepValidation';
import BrandLogo, { findBrand } from '../components/BrandLogo';

const STEPS = {
  BOOKMAKER: 'bookmaker',
  ACCOUNT: 'account',
  AMOUNT: 'amount',
  OPERATOR: 'operator',
  PHONE: 'phone',
  RETRAIT_ESPECES: 'retrait_especes',
  SUMMARY: 'summary',
  CONFIRMATION: 'confirmation',
};

const STEP_ORDER = [
  STEPS.BOOKMAKER,
  STEPS.ACCOUNT,
  STEPS.AMOUNT,
  STEPS.OPERATOR,
  STEPS.PHONE,
  STEPS.RETRAIT_ESPECES,
  STEPS.SUMMARY,
  STEPS.CONFIRMATION,
];

export default function Withdraw() {
  const navigate = useNavigate();

  const [step, setStep] = useState(STEPS.BOOKMAKER);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  // Message d'invalidation rattache a un champ ; distinct des echecs serveur.
  const [erreurChamp, setErreurChamp] = useState(null);
  // Plus haut index atteint : borne la navigation, interdit de sauter une etape.
  const [indexMaxAtteint, setIndexMaxAtteint] = useState(0);

  // Meme hook que Deposit.jsx : les trois chargeurs etaient dupliques.
  // `direction = withdrawal` : l'operateur peut ne pas supporter les retraits,
  // et l'instruction de paiement retournee est celle du retrait.
  const {
    bookmakers,
    providers,
    paymentMethods,
    reload,
    loading: configLoading,
    methodsLoading,
    error: configError,
    loadPaymentMethods,
  } = usePaymentConfig('withdrawal');

  const [form, setForm] = useState({
    bookmaker_id: '',
    bookmaker_account_id: '',
    amount: '',
    payment_provider_id: '',
    phone_number: '',
    transaction_reference: '',
    // Retrait en espèces : l'agent ne peut traiter que les demandes de sa zone,
    // d'où la ville et le point de retrait. Le code vient du bookmaker.
    withdrawal_city: '',
    withdrawal_point: '',
    bookmaker_otp_code: '',
  });

  const handleBookmakerChange = (e) => {
    const id = e.target.value;
    // L'operateur depend du bookmaker : on l'invalide, ainsi que la reference
    // et la preuve qui en decoulent. Compte, montant et telephone sont gardes.
    setForm((prev) => invaliderDependants({ ...prev, bookmaker_id: id }, 'bookmaker_id'));
    setErreurChamp(null);
    setIndexMaxAtteint(0);
    if (id) loadPaymentMethods(id);
  };

  // Retourne la reference generee, ou null en cas d'echec.
  // Le setForm met a jour l'affichage, mais l'appelant doit utiliser la
  // valeur de retour : setForm est asynchrone et la variable `form`
  // n'est pas rafraichie dans la fermeture de handleSubmit en cours.
  const generateReference = async (transactionType) => {
    try {
      const { data, error } = await invokeEdge(
        'jaspay-transactions',
        '/api/transactions/reference',
        'POST',
        { transaction_type: transactionType }
      );
      if (error) throw error;
      const reference = data && data.transaction_reference;
      if (!reference) {
        setError('Référence de transaction indisponible.');
        return null;
      }
      setForm((prev) => ({ ...prev, transaction_reference: reference }));
      return reference;
    } catch (err) {
      setError(err.message || 'Erreur lors de la génération de la référence.');
      return null;
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!form.bookmaker_id) {
      setError('Veuillez choisir un bookmaker.');
      return;
    }
    if (!form.bookmaker_account_id) {
      setError('Veuillez saisir votre identifiant de compte bookmaker.');
      return;
    }
    if (!form.amount || parseFloat(form.amount) <= 0) {
      setError('Veuillez saisir un montant valide.');
      return;
    }
    if (!form.payment_provider_id) {
      setError('Veuillez choisir un opérateur Mobile Money.');
      return;
    }
    if (!form.phone_number) {
      setError('Veuillez saisir votre numéro de réception.');
      return;
    }
    if (!form.withdrawal_city) {
      setError('Veuillez indiquer la localité de retrait.');
      return;
    }
    if (!form.withdrawal_point) {
      setError('Veuillez indiquer le point de retrait choisi sur le bookmaker.');
      return;
    }
    if (!form.bookmaker_otp_code) {
      setError(
        "Veuillez saisir le code OTP reçu du bookmaker après votre demande de retrait en espèces."
      );
      return;
    }

    setLoading(true);

    try {
      let reference = form.transaction_reference;
      if (!reference) {
        reference = await generateReference('withdrawal');
      }

      // Arret sans POST si la reference n'a pas pu etre obtenue.
      if (!reference) {
        setError(
          "Impossible d'obtenir une référence de transaction. Veuillez réessayer."
        );
        setLoading(false);
        return;
      }

      const { error: txError } = await invokeEdge(
        'jaspay-transactions',
        '/api/transactions',
        'POST',
        {
          transaction_reference: reference,
          transaction_type: 'withdrawal',
          bookmaker_id: form.bookmaker_id,
          bookmaker_account_id: form.bookmaker_account_id,
          amount: form.amount,
          currency: 'XOF',
          payment_provider_id: form.payment_provider_id,
          phone_number: form.phone_number,
          withdrawal_city: form.withdrawal_city,
          withdrawal_point: form.withdrawal_point,
          bookmaker_otp_code: form.bookmaker_otp_code,
        }
      );

      if (txError) throw txError;

      setStep(STEPS.CONFIRMATION);
    } catch (err) {
      setError(err.message || 'Une erreur inattendue est survenue.');
    } finally {
      setLoading(false);
    }
  };

  // La fonction Edge renvoie `provider: { id, name, ... }` (objet imbrique),
  // pas `provider_id`. Lire la mauvaise cle donnait `undefined` sur tous les
  // boutons radio : ils partageaient la meme valeur, donc aucune selection
  // n'etait possible. On accepte les deux formes.
  const providerIdOf = (m) => m?.provider?.id || m?.provider_id || '';

  const getBookmakerName = (id) => {
    const b = bookmakers.find((b) => b.id === id);
    return b ? b.name : '';
  };

  const getProviderName = (id) => {
    const p = providers.find((p) => p.id === id);
    return p ? p.name : '';
  };

  const currentStepIndex = STEP_ORDER.indexOf(step);

  if (step === STEPS.CONFIRMATION) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4">
        <div className="max-w-md w-full glass-panel p-8 md:p-12 text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-success-600 rounded-full mb-6">
            <span className="text-white font-bold text-2xl">✓</span>
          </div>
          <h1 className="text-2xl font-bold text-white mb-2">Demande de retrait enregistrée</h1>
          <p className="text-gray-300 mb-6">
            Votre demande de retrait a été créée et sera traitée par un agent.
          </p>
          <div className="card mb-6">
            <p className="text-sm font-medium text-white mb-2">Référence de transaction</p>
            <p className="text-xl font-mono text-electric-500 font-bold break-all">
              {form.transaction_reference}
            </p>
          </div>
          <div className="space-y-3 text-left text-sm text-gray-300">
            <p><strong>Bookmaker :</strong> {getBookmakerName(form.bookmaker_id)}</p>
            <p><strong>Montant :</strong> {form.amount} XOF</p>
            <p><strong>Opérateur :</strong> {getProviderName(form.payment_provider_id)}</p>
            <p><strong>Numéro de réception :</strong> {form.phone_number}</p>
            <p><strong>Statut :</strong> <span className="text-electric-500 font-medium">En attente</span></p>
          </div>
          <p className="text-xs text-gray-400 mt-6">
            Un agent vérifiera votre demande et vous informera une fois le retrait effectué.
          </p>
          <button
            onClick={() => navigate('/transactions')}
            className="mt-6 btn-primary w-full"
          >
            Voir mes transactions
          </button>
        </div>
      </div>
    );
  }

  // Le retrait N'EXIGE PAS de preuve de paiement (l'utilisateur recoit de
  // l'argent, il n'en envoie pas) : `preuveRequise` et `regleInconnue` ne
  // s'appliquent pas ici et ne sont pas transmis.
  const contexteValidation = {
    bookmakers,
    paymentMethods,
    methodsLoading,
    preuveRequise: false,
    regleInconnue: false,
  };

  const focusChamp = (champ) => {
    if (!champ || typeof document === 'undefined') return;
    const el = document.querySelector(`[name="${champ}"]`);
    if (el && typeof el.focus === 'function') {
      el.focus();
      if (typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    }
  };

  // Meme verrou que le depot : on n'avance que si l'etape courante est valide,
  // et jamais au-dela de l'etape deja atteinte.
  const goToStep = (index) => {
    const cible = Math.max(0, Math.min(STEP_ORDER.length - 1, index));
    const courantIndex = STEP_ORDER.indexOf(step);
    const avance = cible > courantIndex;

    if (avance) {
      if (cible > indexMaxAtteint + 1) return;
      const probleme = validerEtape(step, form, contexteValidation);
      if (probleme) {
        setErreurChamp(probleme);
        setError('');
        focusChamp(probleme.champ);
        return;
      }
      setErreurChamp(null);
      setIndexMaxAtteint((prev) => Math.max(prev, cible));
    } else {
      setErreurChamp(null);
    }

    setStep(STEP_ORDER[cible]);
  };

  return (
    <PageShell>
      <div className="responsive-container py-6">
        <BackButton fallback="/" label="Retour" className="mb-4" />
        <div className="flex flex-col md:flex-row md:items-center justify-between mb-8">
          <div>
            <h1 className="text-2xl font-bold text-white">Effectuer un retrait</h1>
            <p className="text-gray-300">
              Retirez vos gains vers votre numéro Mobile Money.
            </p>
          </div>
          <div className="mt-4 md:mt-0 w-full md:w-auto flex">
            {STEP_ORDER.map((s, i) => (
              <div key={s} className="flex items-center gap-2">
                {(() => {
                  const accessible = peutAllerA(currentStepIndex, indexMaxAtteint)(i);
                  return (
                    <div
                      onClick={() => { if (accessible) goToStep(i); }}
                      aria-disabled={!accessible}
                      title={accessible ? undefined : 'Complétez les étapes précédentes'}
                      className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                        step === s
                          ? 'bg-electric-500 text-white'
                          : i < currentStepIndex
                            ? 'bg-success-600 text-white'
                            : accessible
                              ? 'bg-white/25 text-white cursor-pointer hover:bg-white/35'
                              : 'bg-white/15 text-gray-400 cursor-not-allowed'
                      }`}
                    >
                      {i + 1}
                    </div>
                  );
                })()}
                {i < STEP_ORDER.length - 1 && (
                  <div className={`h-px w-4 ${step === s ? 'bg-electric-500' : 'bg-white/20'}`} />
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Panne de configuration.
            `configError` etait extrait du hook mais n'etait affiche NULLE PART
            dans la page. Quand l'Edge et le repli Supabase echouaient tous les
            deux, le hook levait bien une erreur, la page l'ignorait, et
            l'utilisateur voyait une etape vide sans comprendre pourquoi. */}
        {configError && (
          <div
            role="alert"
            className="mb-6 p-3 bg-danger/20 border border-danger/40 text-danger text-sm rounded-lg flex flex-col sm:flex-row sm:items-center gap-3 justify-between"
          >
            <span>{configError}</span>
            <button
              type="button"
              onClick={reload}
              className="shrink-0 px-3 py-1.5 rounded-lg border border-danger/50 text-danger hover:bg-danger/10 transition-colors text-xs font-medium"
            >
              Réessayer
            </button>
          </div>
        )}

        {error && (
          <div className="mb-6 p-3 bg-danger/20 border border-danger/40 text-danger text-sm rounded-lg">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="card space-y-6">
          {/* Étape 1 : Bookmaker */}
          {step === STEPS.BOOKMAKER && (
            <>
              <h2 className="text-lg font-bold text-white mb-4">1. Choisir votre bookmaker</h2>

              {configLoading && (
                <div className="flex items-center gap-3 p-4 text-sm text-gray-300" role="status">
                  <span className="w-4 h-4 border-2 border-electric-500 border-t-transparent rounded-full animate-spin" aria-hidden="true" />
                  Chargement des bookmakers…
                </div>
              )}

              {!configLoading && !configError && bookmakers.length === 0 && (
                <p className="p-4 text-sm text-gray-300" role="status">
                  Aucun bookmaker n&apos;est disponible pour le moment.
                </p>
              )}

              <div className="space-y-3">
                {bookmakers.map((b) => (
                  <label key={b.id} aria-label={b.name} className="flex items-center gap-3 cursor-pointer p-3 border rounded-lg hover:border-electric-500 hover:bg-white/10 transition-colors border-white/20">
                    <input
                      type="radio"
                      name="bookmaker_id"
                      value={b.id}
                      checked={form.bookmaker_id === b.id}
                      onChange={handleBookmakerChange}
                      className="w-4 h-4 text-electric-500"
                    />
                    {/* Le logo officiel porte deja le nom commercial.
                        On ne le repete donc pas en texte, et on n affiche
                        jamais le slug technique (`1xbet`, `melbet`) qui
                        n a aucun sens pour l utilisateur. Le nom reste
                        accessible aux lecteurs d ecran via aria-label
                        porte par le libelle, et l image garde son alt. */}
                    <BrandLogo name={b.name} className="h-7 w-auto max-w-[110px]" />
                    {!findBrand(b.name)?.src && (
                      <span className="font-medium text-white min-w-0 truncate">{b.name}</span>
                    )}
                  </label>
                ))}
              </div>
            </>
          )}

          {/* Étape 2 : Identifiant compte */}
          {step === STEPS.ACCOUNT && (
            <>
              <h2 className="text-lg font-bold text-white mb-4">2. Identifiant du compte bookmaker</h2>
              <div className="space-y-2">
                <label className="label-text">Identifiant de compte</label>
                <input
                  type="text"
                  name="bookmaker_account_id"
                  className="input-field"
                  placeholder="Ex: 123456789"
                  value={form.bookmaker_account_id}
                  onChange={(e) => setForm((prev) => ({ ...prev, bookmaker_account_id: e.target.value }))}
                  required
                />
              </div>
            </>
          )}

          {/* Étape 3 : Montant */}
          {step === STEPS.AMOUNT && (
            <>
              <h2 className="text-lg font-bold text-white mb-4">3. Montant du retrait</h2>
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="label-text">Montant (XOF)</label>
                  {/* `type="text"` + `inputMode="numeric"` : le type "number"
                      acceptait « e », « E », « + » et « - » (notation
                      scientifique). Le clavier numérique mobile est conserve,
                      le filtrage est fait par notre code, y compris au
                      collage. Voir utils/numericInput.js. */}
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    className="input-field"
                    placeholder="0"
                    name="amount"
                    value={form.amount}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, amount: nettoyerSaisieNumerique(e.target.value) }))
                    }
                    onKeyDown={bloquerTouchesNumeriques}
                    required
                    aria-describedby="montant-aide"
                  />
                  <p id="montant-aide" className="text-xs text-gray-400">
                    Chiffres uniquement. Pas de lettre, pas de signe.
                  </p>
                </div>
              </div>
            </>
          )}

          {/* Étape 4 : Opérateur */}
          {step === STEPS.OPERATOR && (
            <>
              <h2 className="text-lg font-bold text-white mb-4">4. Opérateur Mobile Money</h2>
              <div className="space-y-3">
                {/* Memes trois etats que le depot : chargement, erreur, absence
                    reelle. Un message unique laissait croire a une absence de
                    configuration alors que la requete etait en cours. */}
                {methodsLoading && (
                  <div className="flex items-center gap-3 p-3 text-sm text-gray-300" role="status">
                    <span className="w-4 h-4 border-2 border-electric-500 border-t-transparent rounded-full animate-spin" aria-hidden="true" />
                    Chargement des opérateurs…
                  </div>
                )}

                {!methodsLoading && configError && (
                  <div role="alert" className="p-3 bg-danger/20 border border-danger/40 text-danger text-sm rounded-lg flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
                    <span>{configError}</span>
                    <button
                      type="button"
                      onClick={reload}
                      className="shrink-0 px-3 py-1.5 rounded-lg border border-danger/50 hover:bg-danger/10 transition-colors text-xs font-medium"
                    >
                      Réessayer
                    </button>
                  </div>
                )}

                {!methodsLoading && !configError && paymentMethods.length === 0 && (
                  <p className="text-sm text-gray-300 p-3 bg-white/5 rounded-lg" role="status">
                    Aucun opérateur Mobile Money n&apos;est configuré pour ce bookmaker
                    en retrait. Choisissez un autre bookmaker ou contactez le support.
                  </p>
                )}
                {paymentMethods.map((m) => (
                  <label key={m.id} aria-label={m.provider.name} className="flex items-center gap-3 cursor-pointer p-3 border rounded-lg hover:border-electric-500 hover:bg-white/10 transition-colors border-white/20">
                    <input
                      type="radio"
                      name="payment_provider_id"
                      value={providerIdOf(m)}
                      checked={form.payment_provider_id === providerIdOf(m)}
                      onChange={(e) => setForm((prev) => ({ ...prev, payment_provider_id: e.target.value }))}
                      className="w-4 h-4 text-electric-500"
                    />
                    <BrandLogo name={m.provider.name} className="h-7 w-auto max-w-[110px]" />
                    <div className="min-w-0">
                      {!findBrand(m.provider.name)?.src && (
                        <div className="font-medium text-white">{m.provider.name}</div>
                      )}
                    </div>
                  </label>
                ))}
              </div>
            </>
          )}

          {/* Étape 5 : Numéro de téléphone */}
          {step === STEPS.PHONE && (
            <>
              <h2 className="text-lg font-bold text-white mb-4">5. Numéro de réception</h2>
              <p className="text-sm text-gray-300 mb-3">
                Le montant sera envoyé sur ce numéro Mobile Money.
              </p>
              <div className="space-y-2">
                <label className="label-text">Numéro de réception</label>
                <input
                  type="tel"
                  className="input-field"
                  placeholder="+228 XX XX XX XX"
                  name="phone_number"
                  value={form.phone_number}
                  onChange={(e) => setForm((prev) => ({ ...prev, phone_number: e.target.value }))}
                  required
                />
              </div>
              <div className="p-3 bg-success-600/15 border border-success-600/30 rounded-lg">
                <p className="text-sm text-success-500">
                  <strong>Important :</strong> Ne communiquez jamais votre code PIN Mobile Money.
                  L'agent vérifiera le paiement avant validation définitive.
                </p>
              </div>
            </>
          )}

          {/* Étape 6 : Récapitulatif */}
          {step === STEPS.RETRAIT_ESPECES && (
            <>
              <h2 className="text-lg font-bold text-white mb-2">5. Retrait en espèces</h2>
              <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/5 mb-5">
                <p className="text-sm text-amber-200 font-medium mb-2">À faire d'abord, sur votre compte bookmaker</p>
                <ol className="text-xs text-amber-100/80 space-y-1 list-decimal list-inside">
                  <li>Ouvrez la caisse du bookmaker et choisissez le retrait <strong>en espèces</strong>.</li>
                  <li>Saisissez le montant, puis la <strong>ville</strong> et le <strong>point de retrait</strong>.</li>
                  <li>Validez : vous recevez un <strong>code OTP</strong> par SMS.</li>
                </ol>
                <p className="text-xs text-amber-100/70 mt-2">
                  Un agent ne peut traiter que les demandes de sa zone : indiquez exactement la
                  localité et le point choisis sur le bookmaker.
                </p>
              </div>

              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="label-text">Localité du retrait *</label>
                  <input
                    type="text"
                    className="input-field"
                    placeholder="Ex : Bobo-Dioulasso"
                    name="withdrawal_city"
                    value={form.withdrawal_city}
                    onChange={(e) => setForm((prev) => ({ ...prev, withdrawal_city: e.target.value }))}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <label className="label-text">Point de retrait *</label>
                  <input
                    type="text"
                    className="input-field"
                    placeholder="Nom du point choisi sur le bookmaker"
                    name="withdrawal_point"
                    value={form.withdrawal_point}
                    onChange={(e) => setForm((prev) => ({ ...prev, withdrawal_point: e.target.value }))}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <label className="label-text">Code OTP du bookmaker *</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    className="input-field font-mono tracking-widest"
                    placeholder="Code reçu par SMS"
                    value={form.bookmaker_otp_code}
                    onChange={(e) => setForm((prev) => ({ ...prev, bookmaker_otp_code: e.target.value.trim() }))}
                    required
                  />
                  <p className="text-xs text-gray-400">
                    C'est ce code que l'agent utilisera pour décrocher l'argent. Ne le communiquez
                    qu'à l'agent du point de retrait.
                  </p>
                </div>
              </div>
            </>
          )}

          {step === STEPS.SUMMARY && (
            <>
              <h2 className="text-lg font-bold text-white mb-4">6. Récapitulatif</h2>
              <div className="space-y-4 p-4 bg-white/5 rounded-lg">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-300">Bookmaker</span>
                  <span className="font-medium text-white">{getBookmakerName(form.bookmaker_id)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-300">Identifiant compte</span>
                  <span className="font-medium text-white">{form.bookmaker_account_id}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-300">Montant</span>
                  <span className="font-medium text-white">{form.amount} XOF</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-300">Opérateur</span>
                  <span className="font-medium text-white">{getProviderName(form.payment_provider_id)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-300">Numéro de réception</span>
                  <span className="font-medium text-white">{form.phone_number}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-300">Localité de retrait</span>
                  <span className="font-medium text-white">{form.withdrawal_city}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-300">Point de retrait</span>
                  <span className="font-medium text-white">{form.withdrawal_point}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-300">Code OTP</span>
                  <span className="font-medium text-white font-mono tracking-widest">
                    {'•'.repeat(Math.max(String(form.bookmaker_otp_code).length, 4))}
                  </span>
                </div>
              </div>
            </>
          )}

          {erreurChamp && (
            <div role="alert" className="mt-6 p-3 rounded-lg bg-danger/20 border border-danger/40 text-danger text-sm flex items-start gap-2">
              <svg className="w-4 h-4 shrink-0 mt-0.5" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01M10.3 3.9 2.6 17a2 2 0 0 0 1.7 3h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
              </svg>
              <span>{erreurChamp.message}</span>
            </div>
          )}

          {/* Boutons de navigation */}
          <div className="flex flex-col sm:flex-row sm:justify-between gap-4 pt-6">
            {currentStepIndex > 0 && (
              <button
                type="button"
                onClick={() => goToStep(currentStepIndex - 1)}
                className="btn-secondary w-full sm:w-auto"
              >
                Précédent
              </button>
            )}
            {step === STEPS.SUMMARY ? (
              <button
                type="submit"
                className="btn-primary w-full sm:w-auto"
                disabled={loading}
              >
                {loading ? 'Création en cours…' : 'Générer la référence'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => goToStep(currentStepIndex + 1)}
                className="btn-primary w-full sm:w-auto"
              >
                Suivant
              </button>
            )}
          </div>
        </form>

        <div className="mt-8 p-4 bg-white/5 rounded-lg text-sm text-gray-300">
          <p className="font-medium text-white mb-2">Comment fonctionne le retrait ?</p>
          <ul className="list-disc list-inside space-y-1">
            <li>Choisissez votre bookmaker.</li>
            <li>Saisissez votre identifiant de compte bookmaker.</li>
            <li>Indiquez le montant à retirer en XOF.</li>
            <li>Sélectionnez votre opérateur Mobile Money.</li>
            <li>Un agent traitera votre demande et effectuera le virement.</li>
          </ul>
        </div>
      </div>
    </PageShell>
  );
}
