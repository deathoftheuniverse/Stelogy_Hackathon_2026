import Link from 'next/link';
import { requireAdmin, getT } from '@/lib/session';
import { listTemplates } from '@/lib/templates';
import { loadExamples } from '@/lib/actions';
import UploadCard from '@/components/UploadCard';

const ST = { draft: ['Brouillon', 'warning'], published: ['Publié', 'success'], archived: ['Archivé', 'muted'] };
export default async function Templates() {
  await requireAdmin();
  const { t } = await getT();
  const ts = listTemplates();
  return (
    <>
      <div className="crumb">Workspace / {t('templates')}</div>
      <h1>{t('templates')}</h1>
      <p className="sub">Modèles importés depuis Word, à vérifier puis publier. Chaque publication crée une nouvelle version.</p>
      <UploadCard labels={{ title: t('aiBuilder'), upload: t('upload'), docx: t('docxOnly'), select: t('select') }} />
      {ts.length === 0 && (
        <form action={loadExamples} className="card">
          <p className="muted" style={{ marginTop: 0 }}>Aucun modèle. Pour la démo, vous pouvez charger directement les 5 formulaires de référence (RH1, RH2, RH8, RH9, RH10).</p>
          <button className="btn dark">Charger les 5 formulaires de référence</button>
        </form>
      )}
      {ts.map((x) => {
        const unc = x.def.sections.flatMap((s) => s.fields).filter((f) => f.required === 'indetermine').length;
        return (
          <Link key={x.id} href={`/templates/${x.id}`} className="row">
            <span><b>{x.code}</b> — {x.def.title} <span className="muted small">v{x.version}</span>
              {x.def.splitNote && <span className="badge b-info" style={{ marginLeft: 8 }}>issu d’un document à 2 formulaires</span>}</span>
            <span style={{ display: 'flex', gap: 6 }}>
              {x.status === 'draft' && unc > 0 && <span className="badge b-warning">{unc} à décider</span>}
              <span className={`badge b-${ST[x.status][1]}`}>{ST[x.status][0]}</span>
            </span>
          </Link>
        );
      })}
    </>
  );
}
