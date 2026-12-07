'use client';
import { useEffect, useState } from 'react';
import { resetSignaturePassword } from '@/lib/actions';
import SignaturePassword from './SignaturePassword';

export default function ResetSignaturePassword({ lang }) {
  const en = lang === 'en';
  const [token, setToken] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { setToken(window.location.hash.slice(1)); }, []);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const result = await resetSignaturePassword(token, password);
      if (result.error) setError(result.error);
      else {
        setDone(true); setToken(''); setPassword('');
        window.history.replaceState(null, '', window.location.pathname);
      }
    } catch { setError(en ? 'Try again.' : 'Réessayez.'); }
    finally { setBusy(false); }
  }
  return <div className="card">
    <h1>{en ? 'Reset signature password' : 'Réinitialiser le mot de passe de signature'}</h1>
    {done ? <p role="status">{en ? 'Your new password is ready to use.' : 'Votre nouveau mot de passe est prêt à être utilisé.'}</p> :
      <form onSubmit={submit}>
        <SignaturePassword label={en ? 'New password (at least 4 characters)' : 'Nouveau mot de passe (4 caractères minimum)'} value={password} onChange={setPassword} lang={lang} autoComplete="new-password" />
        {error && <p role="alert">{error}</p>}
        <button className="btn" disabled={busy || password.length < 4}>{en ? 'Save new password' : 'Enregistrer le nouveau mot de passe'}</button>
      </form>}
  </div>;
}
