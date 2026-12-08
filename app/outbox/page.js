import { requireAdmin, getT } from '@/lib/session';
import { db } from '@/lib/db';
import { show } from '@/lib/i18n';
export default async function Outbox() {
  await requireAdmin();
  const { lang, t } = await getT();
  const L = (fr, en) => (lang === 'en' ? en : fr);
  const rows = db().prepare('SELECT * FROM outbox ORDER BY id DESC LIMIT 100').all();
  return (
    <>
      <div className="crumb">Workspace / {t('outbox')}</div>
      <h1>{t('outbox')}</h1>
      <p className="sub">
        {L(
          'État des notifications envoyées via le serveur SMTP configuré.',
          'Delivery status for notifications sent through the configured SMTP server.',
        )}
      </p>
      {rows.length === 0 && <p className="muted">{t('none')}</p>}
      {rows.map(m => (
        <details key={m.id} className="card">
          <summary style={{ cursor: 'pointer' }}>
            <b>{m.subject}</b>{' '}
            <span className="muted small">
              → {m.to_addr} · {m.created_at.slice(0, 16).replace('T', ' ')} · {show(m.status, lang)}
            </span>
            {m.preview_url && (
              <>
                {' '}
                ·{' '}
                <a href={m.preview_url} target="_blank" rel="noreferrer">
                  {L('aperçu', 'preview')}
                </a>
              </>
            )}
          </summary>
          <pre style={{ whiteSpace: 'pre-wrap', fontSize: 13 }}>
            {m.body.replace(/\/sign\/[\w-]+/g, '/sign/••••••')}
          </pre>
        </details>
      ))}
    </>
  );
}
