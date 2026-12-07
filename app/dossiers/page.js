import Link from 'next/link';
import { requireUser, getT } from '@/lib/session';
import { visibleDossiers } from '@/lib/queries';
import { StatusBadge } from '@/components/Badge';

export default async function Dossiers() {
  const u = await requireUser();
  const { lang, t } = await getT();
  const L = (fr, en) => (lang === 'en' ? en : fr);
  const ds = visibleDossiers(u);
  return (
    <>
      <div className="crumb">Workspace / {t('documents')}</div>
      <h1>{t('documents')}</h1>
      <p className="sub"><Link className="btn" href="/dossiers/new">+ {t('newDossier')}</Link></p>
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
