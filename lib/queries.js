import { db, getTemplate } from './db';

export function visibleDossiers(u) {
  const rows = db().prepare(`SELECT d.*, t.code, t.version AS tversion, t.def AS tdef, r.name AS requester
    FROM dossiers d JOIN templates t ON t.id = d.template_id JOIN users r ON r.id = d.requester_id ORDER BY d.updated_at DESC`).all();
  return rows.map((d) => ({ ...d, tdef: JSON.parse(d.tdef) })).filter((d) => canView(d, u));
}

export function canView(d, u) {
  if (!u) return false;
  if (u.role === 'admin' || d.requester_id === u.id) return true;
  const def = d.tdef || getTemplate(d.template_id).def;
  if (def.workflow.validator?.userId === u.id) return true;
  return !!db().prepare('SELECT 1 FROM steps WHERE dossier_id = ? AND user_id = ?').get(d.id, u.id);
}
