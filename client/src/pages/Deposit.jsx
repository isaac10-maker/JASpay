import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { invokeEdge } from '../lib/edgeFunctions';
import { usePaymentConfig } from '../hooks/usePaymentConfig';
import BackButton from '../components/BackButton';
import PageShell from '../components/PageShell';
import { bloquerTouchesNumeriques, nettoyerSaisieNumerique } from '../utils/numericInput';
import { invaliderDependants, peutAllerA, validerEtape } from '../utils/stepValidation';
import BrandLogo, { findBrand } from '../components/BrandLogo';
import PaymentInstruction from '../components/PaymentInstruction';
import ProofUpload from '../components/ProofUpload';

const STEPS = {
  BOOKMAKER: 'bookmaker',
  ACCOUNT: 'account',
  AMOUNT: 'amount',
  OPERATOR: 'operator',
  PHONE: 'phone',
  SUMMARY: 'summary',
  CONFIRMATION: 'confirmation',
};

const STEP_ORDER = [
  STEPS.BOOKMAKER,
  STEPS.ACCOUNT,
  STEPS.AMOUNT,
  STEPS.OPERATOR,
  STEPS.PHONE,
  STEPS.SUMMARY,
  STEPS.CONFIRMATION,
];

export default function Deposit() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [step, setStep] = useState(STEPS.BOOKMAKER);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  // Message d'invalidation rattache a un champ precis. Il est distinct de
  // `error`, qui reste reserve aux echecs serveur : un champ mal rempli n'est
  // pas une panne, et un echec serveur n'est pas une faute de saisie.
  const [erreurChamp, setErreurChamp] = useState(null);
  // Plus haut index reellement atteint. Il borne la navigation : on peut
  // revenir en arriere librement, jamais sauter vers une etape non validee.
  const [indexMaxAtteint, setIndexMaxAtteint] = useState(0);
  // Vrai pendant le televersement de la preuve : le bouton de validation est
  // desactive, ce qui evite de soumettre un depot dont la preuve est encore
  // en cours d'envoi (et donc absente du bucket a l'arrivee cote serveur).
  const [preuveEnvoi, setPreuveEnvoi] = useState(false);

  // Chargement des bookmakers, operateurs et moyens de paiement.
  // Le hook est partage avec Withdraw.jsx : les trois fonctions de chargement
  // etaient jusqu'ici copiees a l'identique dans les deux pages.
  const {
    bookmakers,
    providers,
    paymentMethods,
    loading: configLoading,
    methodsLoading,
    reload,
    error: configError,
    degraded,
    loadPaymentMethods,
  } = usePaymentConfig('deposit');

  const [form, setForm] = useState({
    bookmaker_id: '',
    bookmaker_account_id: '',
    amount: '',
    payment_provider_id: '',
    phone_number: '',
    transaction_reference: '',
    payment_proof_path: '',
  });

  // La fonction Edge renvoie `provider: { id, name, ... }` (objet imbrique),
  // pas `provider_id`. Lire la mauvaise cle donnait `undefined` sur tous les
  // boutons radio : ils partageaient la meme valeur, donc aucune selection
  // n'etait possible. On accepte les deux formes.
  const providerIdOf = (m) => m?.provider?.id || m?.provider_id || '';

  // Le moyen de paiement selectionne determine si une capture de recu est exigee.
  //
  // La regle appartient a l'instruction de paiement, que jaspay-config joint
  // desormais a chaque methode. Elle etait auparavant cherchee sur la methode
  // elle-meme, ou la colonne n'existe pas : la condition etait toujours fausse
  // et la preuve n'etait jamais demandee.
  const moyenCourant = paymentMethods.find(
    (m) => providerIdOf(m) === form.payment_provider_id
  );
  const instructionCourante = moyenCourant?.instruction || null;
  const preuveRequise = Boolean(moyenCourant?.requires_receipt);

  // Si l'Edge n'a pas repondu, l'instruction est inconnue : on ne peut pas
  // affirmer qu'aucun recu n'est exige. On refuse d'avancer plutot que de
  // laisser passer un depot non verifiable — le serveur le refuserait de
  // toute facon, autant le dire avant la saisie.
  const regleInconnue = degraded && Boolean(form.payment_provider_id);

  const handleBookmakerChange = (e) => {
    const id = e.target.value;
    // Changer de bookmaker rend l'operateur choisi potentiellement invalide :
    // on le reinitialise, ainsi que la reference et la preuve qui en dependent.
    // Le compte, le montant et le telephone sont conserves.
    setForm((prev) => invaliderDependants({ ...prev, bookmaker_id: id }, 'bookmaker_id'));
    setErreurChamp(null);
    setIndexMaxAtteint(0);
    // La requete n'est lancee que si le bookmaker est reellement choisi : plus
    // d'appel reseau sur un identifiant vide.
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
      setError('Veuillez saisir votre numéro de téléphone.');
      return;
    }
    // La regle de preuve est inconnue (Edge indisponible) : on ne soumet pas.
    if (regleInconnue) {
      setError(
        "Les conditions de paiement de cet opérateur n'ont pas pu être vérifiées. Rechargez la page avant de continuer."
      );
      return;
    }
    if (preuveRequise && !form.payment_proof_path) {
      setError(
        "Cet opérateur exige la capture du reçu de dépôt : sans elle, la transaction peut être annulée."
      );
      return;
    }

    setLoading(true);

    try {
      let reference = form.transaction_reference;
      if (!reference) {
        reference = await generateReference('deposit');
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
          transaction_type: 'deposit',
          bookmaker_id: form.bookmaker_id,
          bookmaker_account_id: form.bookmaker_account_id,
          amount: form.amount,
          currency: 'XOF',
          payment_provider_id: form.payment_provider_id,
          phone_number: form.phone_number,
          payment_proof_path: form.payment_proof_path || null,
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
          <h1 className="text-2xl font-bold text-white mb-2">Demande enregistrée</h1>
          <p className="text-gray-300 mb-6">
            Votre demande de dépôt a été créée avec succès.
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
            <p><strong>Numéro :</strong> {form.phone_number}</p>
            <p><strong>Statut :</strong> <span className="text-electric-500 font-medium">En attente</span></p>
          </div>
          <p className="text-xs text-gray-400 mt-6">
            Un agent va vérifier votre paiement. Vous pouvez suivre l'état de votre demande dans "Mes transactions".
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

  const contexteValidation = {
    bookmakers,
    paymentMethods,
    methodsLoading,
    preuveRequise,
    regleInconnue,
  };

  // Place le focus sur le premier champ invalide, pour que l'utilisateur
  // n'ait pas a chercher ce qui manque.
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

  /**
   * Navigation entre etapes.
   *
   * Avant : `setStep(STEP_ORDER[index])` sans aucune verification. On pouvait
   * atteindre l'etape 4 sans bookmaker et l'etape 5 sans operateur, et
   * l'utilisateur ne decouvrait ce qui manquait qu'a la derniere etape.
   *
   * Maintenant : avancer exige que l'etape courante soit valide, et l'index
   * cible ne peut pas depasser celui deja atteint.
   */
  const goToStep = (index) => {
    const cible = Math.max(0, Math.min(STEP_ORDER.length - 1, index));
    const courantIndex = STEP_ORDER.indexOf(step);
    const avance = cible > courantIndex;

    if (avance) {
      // On ne peut avancer que d'une etape a la fois, et seulement si l'etape
      // courante est valide.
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
      // Retour en arriere : toujours permis, sans effacer la saisie.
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
            <h1 className="text-2xl font-bold text-white">Effectuer un dépôt</h1>
            <p className="text-gray-300">
              Alimentez votre compte bookmaker via Mobile Money.
            </p>
          </div>
          <div className="mt-4 md:mt-0 w-full md:w-auto flex">
            {STEP_ORDER.map((s, i) => (
              <div key={s} className="flex items-center gap-2">
                {/* Les numeros d'etape ne sont PAS des boutons : cliquer sur
                    une etape future ne fait rien. Le verrou est aussi pose
                    dans `goToStep` (defense en profondeur) et signale a
                    l'utilisateur par `aria-disabled` + curseur. */}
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

              {/* Pendant le chargement, la liste est vide : sans ce message, la
                  page affichait un cadre sans contenu, ce qui se confond avec
                  une absence de bookmaker configure. */}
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
              <p className="text-sm text-gray-300 mb-3">
                Votre identifiant de compte sur {getBookmakerName(form.bookmaker_id) || 'le bookmaker sélectionné'}.
              </p>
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
              <h2 className="text-lg font-bold text-white mb-4">3. Montant du dépôt</h2>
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
                    name="amount"
                    className="input-field"
                    placeholder="0"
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
                {paymentMethods.length > 0 && (
                  <div className="p-3 bg-white/5 rounded-lg">
                    <p className="text-xs text-gray-300">
                      Limites et frais selon l'opérateur sélectionné à l'étape suivante.
                    </p>
                  </div>
                )}
              </div>
            </>
          )}

          {/* Étape 4 : Opérateur */}
          {step === STEPS.OPERATOR && (
            <>
              <h2 className="text-lg font-bold text-white mb-4">4. Opérateur Mobile Money</h2>
              <div className="space-y-3">
                {/* Trois etats distincts, au lieu d un seul message trompeur.
                    Avant, des que `paymentMethods` etait vide — parce que la
                    requete etait encore en cours, ou parce qu elle avait
                    echoue — la page annoncait « aucun operateur disponible ».
                    L utilisateur en concluait que la configuration etait vide
                    alors que les operateurs existaient bel et bien. */}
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
                    en dépôt. Choisissez un autre bookmaker ou contactez le support.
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
                    {/* Meme regle que pour les bookmakers : le logo porte le
                        nom, on ne le repete pas. Seules les bornes de montant
                        restent en texte, car elles sont une information utile
                        et absente du logo. */}
                    <BrandLogo name={m.provider.name} className="h-7 w-auto max-w-[110px]" />
                    <div className="min-w-0">
                      {!findBrand(m.provider.name)?.src && (
                        <div className="font-medium text-white">{m.provider.name}</div>
                      )}
                      {m.min_amount > 0 || m.max_amount > 0 ? (
                        <div className="text-xs text-gray-400">
                          {Number(m.min_amount).toLocaleString('fr-FR')} - {Number(m.max_amount).toLocaleString('fr-FR')} XOF
                        </div>
                      ) : null}
                    </div>
                  </label>
                ))}
              </div>

              <PaymentInstruction
                providerId={form.payment_provider_id}
                direction="deposit"
                instruction={instructionCourante}
                montant={form.amount}
                montantConnu={String(form.amount).trim() !== ''}
              />
            </>
          )}

          {/* Étape 5 : Numéro de téléphone */}
          {step === STEPS.PHONE && (
            <>
              <h2 className="text-lg font-bold text-white mb-4">5. Numéro de téléphone</h2>
              <p className="text-sm text-gray-300 mb-3">
                Ce numéro recevra la demande de paiement Mobile Money.
              </p>
              <div className="space-y-2">
                <label className="label-text">Numéro Mobile Money</label>
                <input
                  type="tel"
                  name="phone_number"
                  className="input-field"
                  placeholder="+228 XX XX XX XX"
                  value={form.phone_number}
                  onChange={(e) => setForm((prev) => ({ ...prev, phone_number: e.target.value }))}
                  required
                />
              </div>
              <div className="p-3 bg-success-600/15 border border-success-600/30 rounded-lg">
                <p className="text-sm text-success-500">
                  <strong>Important :</strong> Ne communiquez jamais votre code PIN Mobile Money.
                  Vous devez confirmer l'opération vous-même sur l'interface officielle de votre opérateur.
                </p>
              </div>
            </>
          )}

          {/* Étape 6 : Récapitulatif */}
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
                  <span className="text-gray-300">Numéro</span>
                  <span className="font-medium text-white">{form.phone_number}</span>
                </div>
              </div>

              {preuveRequise && (
                <>
                  <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg">
                    <p className="text-sm text-amber-200">
                      <strong>Reçu obligatoire.</strong> Cet opérateur ne prélève pas
                      automatiquement la somme : joignez la capture du reçu, sinon un agent
                      ne pourra pas valider votre dépôt.
                    </p>
                  </div>
                  <ProofUpload
                    userId={user?.id}
                    value={form.payment_proof_path}
                    disabled={loading}
                    onChange={(chemin) =>
                      setForm((prev) => ({ ...prev, payment_proof_path: chemin }))
                    }
                    onError={(message) =>
                      setError(message || "L'envoi de la capture a échoué.")
                    }
                    onUploadingChange={setPreuveEnvoi}
                  />
                </>
              )}
            </>
          )}

          {/* Message d'invalidation, rattache a un champ precis. Le role
              "alert" le fait annoncer par les lecteurs d'ecran. */}
          {erreurChamp && (
            <div
              role="alert"
              className="mt-6 p-3 rounded-lg bg-danger/20 border border-danger/40 text-danger text-sm flex items-start gap-2"
            >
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
                disabled={loading || preuveEnvoi}
              >
                {preuveEnvoi
                  ? 'Envoi de la preuve…'
                  : loading
                    ? 'Création en cours…'
                    : 'Générer la référence'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => goToStep(currentStepIndex + 1)}
                className="btn-primary w-full sm:w-auto"
                disabled={methodsLoading && step === STEPS.OPERATOR}
              >
                Suivant
              </button>
            )}
          </div>
        </form>

        <div className="mt-8 p-4 bg-white/5 rounded-lg text-sm text-gray-300">
          <p className="font-medium text-white mb-2">Comment fonctionne le dépôt ?</p>
          <ul className="list-disc list-inside space-y-1">
            <li>Choisissez votre bookmaker (1xBet, MelBet ou 1Win).</li>
            <li>Saisissez votre identifiant de compte bookmaker.</li>
            <li>Indiquez le montant à déposer en XOF.</li>
            <li>Sélectionnez votre opérateur Mobile Money (Mixx by Yas ou Moov Money).</li>
            <li>Un agent vérifiera votre paiement et validera votre demande.</li>
          </ul>
        </div>
      </div>
    </PageShell>
  );
}
