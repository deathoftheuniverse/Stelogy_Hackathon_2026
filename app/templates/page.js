import Link from 'next/link';
import { requireAdmin, getT } from '@/lib/session';
import { listTemplates } from '@/lib/templates';
import { loadExamples } from '@/lib/actions';
import NewTemplateCard from '@/components/NewTemplateCard';
import { modelReady } from '@/lib/llm';
import { seedReferenceTemplates } from '@/lib/fill';

const ST = { draft: [['Brouillon', 'Draft'], 'warning'], published: [['Publié', 'Published'], 'success'], archived: [['Archivé', 'Archived'], 'muted'] };
export default async function Templates() {
  await requireAdmin();
  seedReferenceTemplates();
  const { lang, t } = await getT();
  const L = (fr, en) => (lang === 'en' ? en : fr);
  const ts = listTemplates();
  return (
    <>
      <div className="crumb">Workspace / {t('templates')}</div>
      <h1>{t('templates')}</h1>
      <p className="sub">{L('Créez un modèle depuis un Word, par l’IA ou dans le constructeur ; vérifiez-le puis publiez. Chaque publication crée une nouvelle version.', 'Create a template from a Word file, with AI or in the builder; review it, then publish. Each publication creates a new version.')}</p>
      <NewTemplateCard lang={lang} aiReady={modelReady()} labels={{ title: t('aiBuilder'), upload: t('upload'), docx: t('docxOnly'), select: t('select') }} />
      {ts.length === 0 && (
        <form action={loadExamples} className="card">
          <p className="muted" style={{ marginTop: 0 }}>{L('Aucun modèle. Pour la démo, vous pouvez charger directement les 5 formulaires de référence (RH1, RH2, RH8, RH10.1, RH10.2).', 'No templates yet. For the demo, you can load the 5 reference forms directly (RH1, RH2, RH8, RH10.1, RH10.2).')}</p>
          <button className="btn dark">{L('Charger les 5 formulaires de référence', 'Load the 5 reference forms')}</button>
        </form>
      )}
      {ts.map((x) => {
        const unc = x.def.sections.flatMap((s) => s.fields).filter((f) => f.required === 'indetermine').length;
        return (
          <Link key={x.id} href={`/templates/${x.id}`} className="row">
            <span><b>{x.code}</b> — {x.def.title} <span className="muted small">v{x.version}</span>
              {x.def.splitNote && <span className="badge b-info" style={{ marginLeft: 8 }}>{L('issu d’un document à 2 formulaires', 'from a 2-form document')}</span>}</span>
            <span style={{ display: 'flex', gap: 6 }}>
              {x.status === 'draft' && unc > 0 && <span className="badge b-warning">{unc} {L('à décider', 'to decide')}</span>}
              <span className={`badge b-${ST[x.status][1]}`}>{ST[x.status][0][lang === 'en' ? 1 : 0]}</span>
            </span>
          </Link>
        );
      })}
    </>
  );
}
