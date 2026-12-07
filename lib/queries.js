import { db, getTemplate } from './db';

export function visibleDossiers(u) {
  const rows = db().prepare(`SELECT d.*, t.code, t.version AS tversion, t.def AS tdef, r.name AS requester
    FROM dossiers d JOIN templates t ON t.id = d.template_id JOIN users r ON r.id = d.requester_id ORDER BY d.updated_at DESC`).all();
  return rows.map((d) => ({ ...d, tdef: JSON.parse(d.tdef) })).filter((d) => canView(d, u));
}

export const PENDING = ['en_attente_validation', 'en_signature', 'retour_rh', 'validation_refusee'];
export function filterDossiers(ds, f) {
  if (f === 'pending') return ds.filter((d) => PENDING.includes(d.status));
  if (f === 'approved') return ds.filter((d) => d.status === 'termine');
  return ds;
}

export function canView(d, u) {
  if (!u) return false;
  if (u.role === 'admin' || d.requester_id === u.id) return true;
  const def = d.tdef || getTemplate(d.template_id).def;
  if (def.workflow.validator?.userId === u.id) return true;
  // Un signataire ne voit le document qu'à partir du moment où sa décision est demandée
  // (invitation envoyée, ou décision déjà prise) — pas tant que son étape est en attente.
  return !!db().prepare("SELECT 1 FROM steps WHERE dossier_id = ? AND user_id = ? AND (status IN ('invited','signed','refused') OR invited_at IS NOT NULL)").get(d.id, u.id);
}
