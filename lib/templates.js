import { db, now, listUsers } from './db';
import { backupTemplate } from './backup';

// Ajoute au JSON proposé les affectations initiales (modifiables) du circuit.
export function prepareDef(form) {
  const users = listUsers();
  const def = structuredClone(form);
  const admin = users.find(u => u.role === 'admin');
  def.workflow.validator = { ...def.workflow.validator, userId: admin?.id ?? null };
  def.workflow.steps = def.workflow.steps.map(st => {
    if (['Demandeur', 'Salarié'].includes(st.role)) return { ...st, assignee: 'requester' };
    const u = st.name && users.find(x => x.name.toLowerCase() === st.name.toLowerCase());
    if (u) return { ...st, assignee: 'user', userId: u.id };
    return { ...st, assignee: 'choose' };
  });
  def.workflow.confirmed = false;
  return def;
}

export function createDraft(def, sourceId = null) {
  const prev =
    db().prepare('SELECT MAX(version) AS v FROM templates WHERE code = ?').get(def.code)?.v ?? 0;
  const id = db()
    .prepare(
      'INSERT INTO templates (code, version, status, def, created_at, source_id) VALUES (?,?,?,?,?,?)',
    )
    .run(def.code, prev + 1, 'draft', JSON.stringify(def), now(), sourceId).lastInsertRowid;
  backupTemplate(db(), id); // sauvegarde JSON dans data/templates
  return id;
}

export function listTemplates() {
  return db()
    .prepare(
      'SELECT id, code, version, status, def, created_at, published_at FROM templates ORDER BY code, version DESC',
    )
    .all()
    .map(t => ({ ...t, def: JSON.parse(t.def) }));
}

export function publishedTemplates() {
  return listTemplates().filter(t => t.status === 'published');
}
