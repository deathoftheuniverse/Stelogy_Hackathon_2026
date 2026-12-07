import Link from 'next/link';
import { requireUser, getT } from '@/lib/session';
import { visibleDossiers, filterDossiers } from '@/lib/queries';
import { StatusBadge } from '@/components/Badge';
import NewDocCard from '@/components/NewDocCard';
import { publishedTemplates } from '@/lib/templates';
import { modelReady } from '@/lib/llm';
import { seedReferenceTemplates } from '@/lib/fill';

export default async function Home() {
  const u = await requireUser();
  seedReferenceTemplates();
  const { lang, t } = await getT();
  const L = (fr, en) => (lang === 'en' ? en : fr);
  const ds = visibleDossiers(u);
  const pending = filterDossiers(ds, 'pending').length;
  const signed = filterDossiers(ds, 'approved').length;
  return (
    <>
      <div className="crumb">Workspace / {t('dashboard')}</div>
      <h1>{t('hrDocs')}</h1>
      <p className="sub">{t('tagline')}</p>
      <div className="grid3">
        <Link href="/dossiers" className="card statlink"><div className="stat">{ds.length}</div>{t('total')}</Link>
        <Link href="/dossiers?f=pending" className="card statlink"><div className="stat w">{pending}</div>{t('pending')}</Link>
        <Link href="/dossiers?f=approved" className="card statlink"><div className="stat s">{signed}</div>{t('signed')}</Link>
      </div>
      {u.role === 'admin' && <NewDocCard lang={lang} aiReady={modelReady()} templates={publishedTemplates().map((x) => ({ id: x.id, code: x.code, title: x.def.title }))} />}
      <h2 style={{ marginTop: 22 }}>{t('recent')}</h2>
      {ds.length === 0 && <p className="muted">{t('none')}</p>}
      {ds.slice(0, 6).map((d) => (
        <Link key={d.id} href={`/dossiers/${d.id}`} className="row">
          <span>▤ {d.tdef.title} <span className="muted small">— n°{d.id}, {d.requester}</span></span>
          <StatusBadge status={d.status} lang={lang} />
        </Link>
      ))}
    </>
  );
}
