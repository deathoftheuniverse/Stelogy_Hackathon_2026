import Link from 'next/link';
import { requireUser, getT } from '@/lib/session';
import { visibleDossiers, filterDossiers } from '@/lib/queries';
import { StatusBadge } from '@/components/Badge';

export default async function Dossiers({ searchParams }) {
  const u = await requireUser();
  const { lang, t } = await getT();
  const L = (fr, en) => (lang === 'en' ? en : fr);
  const all = visibleDossiers(u);
  const f = ['pending', 'approved'].includes((await searchParams)?.f) ? (await searchParams).f : 'all';
  const ds = filterDossiers(all, f);
  const tabs = [['all', L('Tous', 'All'), all.length], ['pending', L('En cours', 'Pending'), filterDossiers(all, 'pending').length], ['approved', L('Signés', 'Approved'), filterDossiers(all, 'approved').length]];
  return (
    <>
      <div className="crumb">Workspace / {t('documents')}</div>
      <h1>{t('documents')}</h1>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '6px 0 14px', flexWrap: 'wrap' }}>
        <div className="tabs" style={{ margin: 0 }}>
          {tabs.map(([k, label, n]) => <Link key={k} href={k === 'all' ? '/dossiers' : `/dossiers?f=${k}`} className={`btn ${f === k ? '' : 'ghost'}`}>{label} <span className="muted small">{n}</span></Link>)}
        </div>
        {u.role === 'admin' && <Link className="btn" style={{ marginLeft: 'auto' }} href="/dossiers/new">+ {t('newDossier')}</Link>}
      </div>
      {ds.length === 0 && <p className="muted">{t('none')}</p>}
      {ds.map((d) => (
        <Link key={d.id} href={`/dossiers/${d.id}`} className="row">
          <span><b>n°{d.id}</b> — {d.tdef.title} <span className="muted small">({d.code} — v{d.tversion}) · {d.requester} · {d.updated_at.slice(0, 10)}</span></span>
          <StatusBadge status={d.status} lang={lang} />
        </Link>
      ))}
    </>
  );
}
