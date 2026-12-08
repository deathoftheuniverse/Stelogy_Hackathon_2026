import { login, requestAccountReset } from '@/lib/actions';
import { getL } from '@/lib/session';
export default async function Login({ searchParams }) {
  const { L } = await getL();
  const { invalid, recovery } = await searchParams;
  return (
    <div style={{ maxWidth: 520, margin: '60px auto' }}>
      <div className="logo" style={{ fontSize: 34 }}>
        S<span style={{ color: 'var(--accent-t)' }}>t</span>elogy
      </div>
      <h1>{L('Connexion', 'Sign in')}</h1>
      <form action={login}>
        <label className="f">
          {L('Identifiant ou e-mail', 'Username or email')}
          <input required type="text" name="login" autoCapitalize="none" autoComplete="username" />
        </label>
        <label className="f">
          {L('Mot de passe du compte', 'Account password')}
          <input required type="password" name="password" autoComplete="current-password" />
        </label>
        {invalid && (
          <p role="alert">
            {L(
              'Connexion impossible. Vérifiez vos identifiants ou réessayez plus tard.',
              'Sign-in failed. Check your credentials or try later.',
            )}
          </p>
        )}
        <button className="btn">{L('Se connecter', 'Sign in')}</button>
      </form>
      <details style={{ marginTop: 16 }} open={!!recovery}>
        <summary>{L('Mot de passe oublié ?', 'Forgot your password?')}</summary>
        <form action={requestAccountReset}>
          <label className="f">
            {L('Identifiant ou e-mail du compte', 'Account username or email')}
            <input name="login" required autoComplete="username" autoCapitalize="none" />
          </label>
          <button className="btn ghost">
            {L('Envoyer le lien de réinitialisation', 'Send reset link')}
          </button>
        </form>
        {recovery === 'requested' && (
          <p role="status">
            {L(
              'Si le compte possède une adresse enregistrée, vérifiez votre messagerie. Si aucun message n’arrive, contactez votre administrateur.',
              'If the account has a registered email, check your inbox. If no message arrives, contact your administrator.',
            )}
          </p>
        )}
        {recovery === 'unavailable' && (
          <p role="alert">
            {L(
              'La messagerie est indisponible. Contactez votre administrateur.',
              'Email is unavailable. Contact your administrator.',
            )}
          </p>
        )}
      </details>
    </div>
  );
}
