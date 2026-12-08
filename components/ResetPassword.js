'use client';
import { useEffect, useState } from 'react';
import { resetSignaturePassword, resetAccountPassword } from '@/lib/actions';
import SignaturePassword from './SignaturePassword';

export default function ResetPassword({ lang, account = false }) {
  const en = lang === 'en';
  const min = account ? 8 : 4;
  const [token, setToken] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    setToken(window.location.hash.slice(1));
  }, []);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const result = await (account ? resetAccountPassword : resetSignaturePassword)(
        token,
        password,
      );
      if (result.error) setError(result.error);
      else {
        setDone(true);
        setToken('');
        setPassword('');
        window.history.replaceState(null, '', window.location.pathname);
      }
    } catch {
      setError(en ? 'Try again.' : 'Réessayez.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="card">
      <h1>
        {account
          ? en
            ? 'Reset account password'
            : 'Réinitialiser le mot de passe du compte'
          : en
            ? 'Reset signature password'
            : 'Réinitialiser le mot de passe de signature'}
      </h1>
      {done ? (
        <p role="status">
          {en
            ? 'Your new password is ready to use.'
            : 'Votre nouveau mot de passe est prêt à être utilisé.'}
          {account && (
            <>
              {' '}
              <a href="/login">{en ? 'Sign in' : 'Se connecter'}</a>
            </>
          )}
        </p>
      ) : (
        <form onSubmit={submit}>
          <SignaturePassword
            label={
              en
                ? `New password (at least ${min} characters)`
                : `Nouveau mot de passe (${min} caractères minimum)`
            }
            value={password}
            onChange={setPassword}
            lang={lang}
            autoComplete="new-password"
          />
          {error && <p role="alert">{error}</p>}
          <button className="btn" disabled={busy || password.length < min}>
            {en ? 'Save new password' : 'Enregistrer le nouveau mot de passe'}
          </button>
        </form>
      )}
    </div>
  );
}
