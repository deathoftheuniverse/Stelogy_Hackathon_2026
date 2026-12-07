import Link from 'next/link';
import { requireUser, getT } from '@/lib/session';
import { visibleDossiers } from '@/lib/queries';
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
  const pending = ds.filter((d) => ['en_attente_validation', 'en_signature', 'retour_rh'].includes(d.status)).length;
  const signed = ds.filter((d) => d.status === 'termine').length;
  return (
    <>
      <div className="crumb">Workspace / {t('dashboard')}</div>
      <h1>{t('hrDocs')}</h1>
      <p className="sub">{t('tagline')}</p>
      <div className="grid3">
        <div className="card"><div className="stat">{ds.length}</div>{t('total')}</div>
        <div className="card"><div className="stat w">{pending}</div>{t('pending')}</div>
        <div className="card"><div className="stat s">{signed}</div>{t('signed')}</div>
      </div>
      <NewDocCard lang={lang} aiReady={modelReady()} templates={publishedTemplates().map((x) => ({ id: x.id, code: x.code, title: x.def.title }))} />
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
