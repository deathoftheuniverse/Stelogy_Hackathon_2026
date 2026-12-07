import { requireAdmin, getT } from '@/lib/session';
import { listUsers } from '@/lib/db';
import { updateUser, addUser } from '@/lib/actions';
export default async function Employees() {
  await requireAdmin();
  const { t } = await getT();
  return (
    <>
      <div className="crumb">Workspace / {t('employees')}</div>
      <h1>{t('employees')}</h1>
      <p className="sub">Référentiel des personnes et adresses e-mail utilisées dans les circuits. Les adresses ne sont jamais déduites du Word.</p>
      <div className="card">
        {listUsers().map((u) => (
          <form key={u.id} action={updateUser} className="fieldrow" style={{ gridTemplateColumns: '1.2fr 1.5fr 1fr 0.8fr auto' }}>
            <input type="hidden" name="id" value={u.id} />
            <input type="text" name="name" defaultValue={u.name} />
            <input type="email" name="email" defaultValue={u.email || ''} placeholder="e-mail manquant" style={!u.email ? { borderColor: '#B45309' } : {}} />
            <input type="text" name="title" defaultValue={u.title || ''} />
            <select name="role" defaultValue={u.role}><option value="user">Utilisateur</option><option value="admin">Admin RH</option></select>
            <button className="btn ghost">✓</button>
          </form>
        ))}
        <form action={addUser} className="fieldrow" style={{ gridTemplateColumns: '1.2fr 1.5fr 1fr auto' }}>
          <input type="text" name="name" placeholder="Nom" required /><input type="email" name="email" placeholder="E-mail" /><input type="text" name="title" placeholder="Fonction" />
          <button className="btn">+ Ajouter</button>
        </form>
      </div>
    </>
  );
}
