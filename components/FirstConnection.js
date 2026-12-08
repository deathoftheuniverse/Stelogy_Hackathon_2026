'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { activateAccount } from '@/lib/actions';
import SignaturePassword from './SignaturePassword';

// Première connexion : le signataire invité active son compte Stelogy avant de consulter et signer.
export default function FirstConnection({ token, name, email, title, role, lang = 'fr' }) {
  const L = (fr, en) => (lang === 'en' ? en : fr);
  const router = useRouter();
  const [pw, setPw] = useState('');
  const [confirm, setConfirm] = useState('');
  const [accept, setAccept] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await activateAccount({ token, password: pw, confirm, accept });
      if (r.error) setError(r.error);
      else router.refresh();
    } catch {
      setError(L('Activation impossible. Réessayez.', 'Activation failed. Try again.'));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="card" style={{ maxWidth: 560, borderColor: 'var(--primary)', borderWidth: 2 }}>
      <h1 style={{ marginTop: 0 }}>{L('Première connexion', 'First sign-in')}</h1>
      <p>
        {L(
          `Bienvenue ${name}. Un document vous attend : `,
          `Welcome ${name}. A document is waiting for you: `,
        )}
        <b>{title}</b>
        {role ? <> ({role})</> : null}.
      </p>
      <p className="small muted">
        {L(
          'Pour sécuriser votre signature, activez votre compte Stelogy en choisissant votre mot de passe. Vous pourrez ensuite consulter le document et le signer.',
          'To secure your signature, activate your Stelogy account by choosing your password. You can then review and sign the document.',
        )}
      </p>
      <form onSubmit={submit}>
        <label className="f">
          {L('Identifiant', 'Username')}
          <input type="email" value={email || ''} readOnly autoComplete="username" />
        </label>
        <SignaturePassword
          lang={lang}
          label={L(
            'Nouveau mot de passe (8 caractères minimum)',
            'New password (at least 8 characters)',
          )}
          value={pw}
          onChange={setPw}
          autoComplete="new-password"
        />
        <SignaturePassword
          lang={lang}
          label={L('Confirmez le mot de passe', 'Confirm the password')}
          value={confirm}
          onChange={setConfirm}
          autoComplete="new-password"
        />
        <label
          className="small"
          style={{ display: 'flex', gap: 8, alignItems: 'flex-start', margin: '12px 0' }}
        >
          <input
            type="checkbox"
            checked={accept}
            onChange={e => setAccept(e.target.checked)}
            style={{ width: 'auto', marginTop: 3 }}
          />
          <span>
            {L(
              'J’accepte que ma signature électronique, apposée depuis ce lien personnel, vaille consentement au contenu du document, et que ses traces (date, empreinte du document) soient conservées.',
              'I agree that my electronic signature, made from this personal link, constitutes consent to the document’s content, and that its evidence (date, document fingerprint) is kept.',
            )}
          </span>
        </label>
        {error && (
          <div className="error-box" role="alert" style={{ marginBottom: 10 }}>
            {error}
          </div>
        )}
        <button className="btn" disabled={busy || pw.length < 8 || !confirm || !accept}>
          {busy
            ? L('Activation…', 'Activating…')
            : L('Activer mon compte et continuer', 'Activate my account and continue')}
        </button>
      </form>
    </div>
  );
}
