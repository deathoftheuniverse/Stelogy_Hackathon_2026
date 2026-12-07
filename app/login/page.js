import { login } from '@/lib/actions';
import { getL } from '@/lib/session';
export default async function Login({ searchParams }) {
  const { L } = await getL();
  const invalid = (await searchParams).invalid;
  return (
    <div style={{ maxWidth: 520, margin: '60px auto' }}>
      <div className="logo" style={{ fontSize: 34 }}>S<span style={{ color: 'var(--accent-t)' }}>t</span>elogy</div>
      <h1>{L('Connexion', 'Sign in')}</h1>
      <form action={login}>
        <label className="f">{L('Identifiant ou e-mail', 'Username or email')}<input required type="text" name="login" autoCapitalize="none" autoComplete="username" /></label>
        <label className="f">{L('Mot de passe du compte', 'Account password')}<input required type="password" name="password" autoComplete="current-password" /></label>
        {invalid && <p role="alert">{L('Connexion impossible. Vérifiez vos identifiants ou réessayez plus tard.', 'Sign-in failed. Check your credentials or try later.')}</p>}
        <button className="btn">{L('Se connecter', 'Sign in')}</button>
      </form>
    </div>
  );
}
