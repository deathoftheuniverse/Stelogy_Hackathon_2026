import { db, getTemplate } from './db';

export function visibleDossiers(u) {
  const rows = db()
    .prepare(
      `SELECT d.*, t.code, t.version AS tversion, t.def AS tdef, r.name AS requester
    FROM dossiers d JOIN templates t ON t.id = d.template_id JOIN users r ON r.id = d.requester_id ORDER BY d.updated_at DESC`,
    )
    .all();
  return rows.map(d => ({ ...d, tdef: JSON.parse(d.tdef) })).filter(d => canView(d, u));
}

export function canView(d, u) {
  if (!u || !d) return false;
  if (d.requester_id === u.id || u.role === 'admin') return true;
  if (d.status === 'en_attente_validation') {
    const def = d.tdef || getTemplate(d.template_id).def;
    return def.workflow.validator?.userId === u.id;
  }
  return !!db()
    .prepare(
      `SELECT 1 FROM steps WHERE dossier_id = ? AND attempt = ? AND user_id = ?
    AND (status = 'signed' OR (status = 'invited' AND ? = 'en_signature'))`,
    )
    .get(d.id, d.attempt || 1, u.id, d.status);
}

export function signedDocuments(user) {
  return db()
    .prepare(
      `SELECT d.id, s.attempt, MAX(s.decided_at) AS signed_at,
    d.attempt AS current_attempt, t.code, t.version AS tversion, r.name AS requester,
    COALESCE(json_extract(a.frozen, '$.title'), json_extract(d.frozen, '$.title'), json_extract(t.def, '$.title')) AS title,
    CASE WHEN a.id IS NULL THEN d.status ELSE 'signature_refusee' END AS status
    FROM steps s JOIN dossiers d ON d.id = s.dossier_id
    JOIN templates t ON t.id = d.template_id JOIN users r ON r.id = d.requester_id
    LEFT JOIN attempts a ON a.dossier_id = d.id AND a.attempt = s.attempt
    WHERE s.user_id = ? AND s.status = 'signed' AND (s.attempt = d.attempt OR a.id IS NOT NULL)
    GROUP BY d.id, s.attempt ORDER BY signed_at DESC, d.id DESC`,
    )
    .all(user.id);
}

export function matchesDocumentFilter(dossier, filter) {
  if (filter === 'pending')
    return ['en_attente_validation', 'en_signature', 'retour_rh'].includes(dossier.status);
  if (filter === 'approved') return dossier.status === 'termine';
  return true;
}
