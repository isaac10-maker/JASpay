import { checkPassword } from '../utils/passwordRules';

/**
 * Liste des conditions du mot de passe, cochées en direct pendant la saisie.
 * À placer sous les champs de création de mot de passe.
 */
export default function PasswordChecklist({ password }) {
  const { rules } = checkPassword(password);

  return (
    <div className="rounded-lg bg-white/5 border border-white/10 p-3" aria-live="polite">
      <p className="text-xs text-gray-300 mb-2">Votre mot de passe doit contenir :</p>
      <ul className="space-y-1">
        {rules.map((r) => (
          <li
            key={r.id}
            className={`flex items-center gap-2 text-xs ${r.ok ? 'text-success-500' : 'text-gray-400'}`}
          >
            <span aria-hidden="true" className="w-4 text-center font-bold">{r.ok ? '✓' : '○'}</span>
            <span>{r.label}</span>
            <span className="sr-only">{r.ok ? ' (validé)' : ' (manquant)'}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
