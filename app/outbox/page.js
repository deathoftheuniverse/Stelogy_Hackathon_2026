import { requireAdmin, getT } from '@/lib/session';
import { db } from '@/lib/db';
export default async function Outbox() {
  await requireAdmin();
  const { t } = await getT();
  const rows = db().prepare('SELECT * FROM outbox ORDER BY id DESC LIMIT 100').all();
  return (
    <>
      <div className="crumb">Workspace / {t('outbox')}</div>
      <h1>{t('outbox')}</h1>
      <p className="sub">Notifications envoyées. Sans SMTP configuré, elles passent par une boîte de test Ethereal (lien « aperçu »).</p>
      {rows.length === 0 && <p className="muted">{t('none')}</p>}
      {rows.map((m) => (
        <details key={m.id} className="card">
          <summary style={{ cursor: 'pointer' }}><b>{m.subject}</b> <span className="muted small">→ {m.to_addr} · {m.created_at.slice(0, 16).replace('T', ' ')} · {m.status}</span>
            {m.preview_url && <> · <a href={m.preview_url} target="_blank" rel="noreferrer">aperçu</a></>}</summary>
          <pre style={{ whiteSpace: 'pre-wrap', fontSize: 13 }}>{m.body.replace(/\/sign\/[\w-]+/g, '/sign/••••••')}</pre>
        </details>
      ))}
    </>
  );
}
