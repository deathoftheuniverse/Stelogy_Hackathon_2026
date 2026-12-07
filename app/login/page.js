import { listUsers } from '@/lib/db';
import { login } from '@/lib/actions';
import { getL } from '@/lib/session';
export default async function Login() {
  const { L } = await getL();
  const users = listUsers();
  return (
    <div style={{ maxWidth: 520, margin: '60px auto' }}>
      <div className="logo" style={{ fontSize: 34 }}>S<span style={{ color: 'var(--accent-t)' }}>t</span>elogy</div>
      <p className="sub">{L('Espace RH', 'HR Workspace')} — {L('démo : choisissez un utilisateur (pas d’authentification réelle).', 'demo: pick a user (no real authentication).')}</p>
      {users.map((u) => (
        <form key={u.id} action={login}>
          <input type="hidden" name="uid" value={u.id} />
          <button className="row" style={{ width: '100%', cursor: 'pointer', font: 'inherit' }}>
            <span><b>{u.name}</b> <span className="muted">— {u.title}</span></span>
            {u.role === 'admin' && <span className="badge b-info">{L('Admin RH', 'HR Admin')}</span>}
          </button>
        </form>
      ))}
    </div>
  );
}
