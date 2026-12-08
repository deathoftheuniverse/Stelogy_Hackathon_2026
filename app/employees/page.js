import { requireAdmin, getT } from '@/lib/session';
import { listUsers } from '@/lib/db';
import { updateUser, addUser } from '@/lib/actions';
export default async function Employees({ searchParams }) {
  const edit = (await searchParams)?.edit === '1';
  await requireAdmin();
  const { lang, t } = await getT();
  const L = (fr, en) => (lang === 'en' ? en : fr);
  return (
    <>
      <div className="crumb">Workspace / {t('employees')}</div>
      <h1>{t('employees')}</h1>
      <p className="sub">
        {L(
          'Référentiel des personnes et adresses e-mail utilisées dans les circuits. Les adresses ne sont jamais déduites du Word.',
          'Directory of people and e-mail addresses used in workflows. Addresses are never inferred from the Word file.',
        )}
      </p>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 10 }}>
        {edit ? (
          <a className="btn" href="/employees">
            ✓ {L('Terminer', 'Done')}
          </a>
        ) : (
          <a className="btn ghost" href="/employees?edit=1">
            ✎ {L('Modifier', 'Edit')}
          </a>
        )}
      </div>
      {!edit && (
        <div className="card">
          <table className="t">
            <thead>
              <tr>
                <th>{L('Nom', 'Name')}</th>
                <th>E-mail</th>
                <th>{L('Fonction', 'Job title')}</th>
                <th>{L('Rôle', 'Role')}</th>
              </tr>
            </thead>
            <tbody>
              {listUsers().map(u => (
                <tr key={u.id}>
                  <td>
                    <b>{u.name}</b>
                  </td>
                  <td>
                    {u.email || (
                      <span style={{ color: 'var(--warning)' }}>
                        {L('e-mail manquant', 'missing e-mail')}
                      </span>
                    )}
                  </td>
                  <td>{u.title || <span className="muted">—</span>}</td>
                  <td>
                    {u.role === 'admin'
                      ? L('Admin RH', 'HR Admin')
                      : u.role === 'hr'
                        ? L('RH', 'HR')
                        : L('Utilisateur', 'User')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {edit && (
        <div className="card">
          {listUsers().map(u => (
            <form
              key={u.id}
              action={updateUser}
              className="fieldrow"
              style={{ gridTemplateColumns: '1.2fr 1.5fr 1fr 0.8fr auto' }}
            >
              <input type="hidden" name="id" value={u.id} />
              <input type="text" name="name" defaultValue={u.name} />
              <input
                type="email"
                name="email"
                defaultValue={u.email || ''}
                placeholder={L('e-mail manquant', 'missing e-mail')}
                style={!u.email ? { borderColor: 'var(--warning)' } : {}}
              />
              <input type="text" name="title" defaultValue={u.title || ''} />
              <select name="role" defaultValue={u.role}>
                <option value="user">{L('Utilisateur', 'User')}</option>
                <option value="hr">{L('RH', 'HR')}</option>
                <option value="admin">{L('Admin RH', 'HR Admin')}</option>
              </select>
              <button className="btn ghost">{L('Enregistrer', 'Save')}</button>
            </form>
          ))}
          <form
            action={addUser}
            className="fieldrow"
            style={{ gridTemplateColumns: '1.2fr 1.5fr 1fr auto' }}
          >
            <input type="text" name="name" placeholder={L('Nom', 'Name')} required />
            <input type="email" name="email" placeholder="E-mail" />
            <input type="text" name="title" placeholder={L('Fonction', 'Job title')} />
            <button className="btn">+ {L('Ajouter', 'Add')}</button>
          </form>
        </div>
      )}
    </>
  );
}
