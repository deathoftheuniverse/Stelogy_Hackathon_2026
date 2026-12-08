'use client';
import { useId, useState } from 'react';
import { requestSignatureReset } from '@/lib/actions';

export default function SignaturePassword({ value, onChange, label, lang, autoComplete, recover }) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const en = lang === 'en';
  const toggle = visible
    ? en
      ? 'Hide password'
      : 'Masquer le mot de passe'
    : en
      ? 'Show password'
      : 'Afficher le mot de passe';
  async function recoverPassword() {
    setBusy(true);
    try {
      const result = await requestSignatureReset();
      setMessage(
        result.error ||
          (en
            ? 'Check your email for the reset link.'
            : 'Consultez votre messagerie pour réinitialiser votre mot de passe.'),
      );
    } catch {
      setMessage(en ? 'Unable to send the link. Try again.' : 'Envoi impossible. Réessayez.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <label className="f" htmlFor={id}>
        {label}
      </label>
      <div style={{ display: 'flex', gap: 6, maxWidth: 420 }}>
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={e => onChange(e.target.value)}
          autoComplete={autoComplete}
        />
        <button
          type="button"
          className="btn ghost"
          aria-label={toggle}
          title={toggle}
          aria-controls={id}
          onClick={() => setVisible(!visible)}
        >
          <svg
            aria-hidden="true"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
          >
            <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z" />
            <circle cx="12" cy="12" r="3" />
            {visible && <path d="m3 3 18 18" />}
          </svg>
        </button>
      </div>
      {recover && (
        <button type="button" className="btn ghost small" disabled={busy} onClick={recoverPassword}>
          {en ? 'Forgot signature password?' : 'Mot de passe de signature oublié ?'}
        </button>
      )}
      {message && <p role="status">{message}</p>}
    </>
  );
}
