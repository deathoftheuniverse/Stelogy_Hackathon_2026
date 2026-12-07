import Link from 'next/link';
import { requireUser, getT } from '@/lib/session';
import { visibleDossiers } from '@/lib/queries';
import { StatusBadge } from '@/components/Badge';
import UploadCard from '@/components/UploadCard';

export default async function Home() {
  const u = await requireUser();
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
      {u.role === 'admin'
        ? <UploadCard lang={lang} labels={{ title: t('aiBuilder'), upload: t('upload'), docx: t('docxOnly'), select: t('select') }} />
        : <div className="card"><Link className="btn" href="/dossiers/new">+ {t('newDossier')}</Link></div>}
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
