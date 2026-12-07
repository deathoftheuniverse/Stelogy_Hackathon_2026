import { db, getTemplate } from './db';

export function visibleDossiers(u) {
  const rows = db().prepare(`SELECT d.*, t.code, t.version AS tversion, t.def AS tdef, r.name AS requester
    FROM dossiers d JOIN templates t ON t.id = d.template_id JOIN users r ON r.id = d.requester_id ORDER BY d.updated_at DESC`).all();
  return rows.map((d) => ({ ...d, tdef: JSON.parse(d.tdef) })).filter((d) => canView(d, u));
}

export function canView(d, u) {
  if (!u || !d) return false;
  if (d.requester_id === u.id) return true;
  if (d.status === 'en_attente_validation') {
    const def = d.tdef || getTemplate(d.template_id).def;
    return def.workflow.validator?.userId === u.id;
  }
  if (d.status !== 'en_signature') return false;
  return !!db().prepare("SELECT 1 FROM steps WHERE dossier_id = ? AND attempt = ? AND user_id = ? AND status = 'invited'").get(d.id, d.attempt || 1, u.id);
}

export function matchesDocumentFilter(dossier, filter) {
  if (filter === 'pending') return ['en_attente_validation', 'en_signature', 'retour_rh'].includes(dossier.status);
  if (filter === 'approved') return dossier.status === 'termine';
  return true;
}
