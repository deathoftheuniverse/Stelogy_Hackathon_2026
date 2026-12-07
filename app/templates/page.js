import Link from 'next/link';
import { requireProcessManager, getT } from '@/lib/session';
import { listTemplates } from '@/lib/templates';
import { loadExamples, deleteTemplate } from '@/lib/actions';
import ConfirmButton from '@/components/ConfirmButton';
import NewTemplateCard from '@/components/NewTemplateCard';
import { modelReady } from '@/lib/llm';
import { seedReferenceTemplates } from '@/lib/fill';

const ST = { draft: [['Brouillon', 'Draft'], 'warning'], published: [['Publié', 'Published'], 'success'], archived: [['Archivé', 'Archived'], 'muted'] };
export default async function Templates() {
  const manager = await requireProcessManager();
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
          <p className="muted" style={{ marginTop: 0 }}>{L('Aucun modèle. Pour la démo, vous pouvez charger directement les 5 formulaires de référence (RH1, RH2, RH8, RH9, RH10).', 'No templates yet. For the demo, you can load the 5 reference forms directly (RH1, RH2, RH8, RH9, RH10).')}</p>
          <button className="btn dark">{L('Charger les 5 formulaires de référence', 'Load the 5 reference forms')}</button>
        </form>
      )}
      {ts.map((x) => {
        const unc = x.def.sections.flatMap((s) => s.fields).filter((f) => f.required === 'indetermine').length;
        return (
          <div key={x.id} style={{ display: 'flex', gap: 8, alignItems: 'stretch' }}>
          <Link href={`/templates/${x.id}`} className="row" style={{ flex: 1 }}>
            <span><b>{x.code}</b> — {x.def.title} <span className="muted small">v{x.version}</span>
              {x.def.splitNote && <span className="badge b-info" style={{ marginLeft: 8 }}>{L('issu d’un document à 2 formulaires', 'from a 2-form document')}</span>}</span>
            <span style={{ display: 'flex', gap: 6 }}>
              {x.status === 'draft' && unc > 0 && <span className="badge b-warning">{unc} {L('à décider', 'to decide')}</span>}
              <span className={`badge b-${ST[x.status][1]}`}>{ST[x.status][0][lang === 'en' ? 1 : 0]}</span>
            </span>
          </Link>
          {x.status !== 'archived' && manager.role === 'admin' && (
            <form action={deleteTemplate} style={{ marginBottom: 8 }}>
              <input type="hidden" name="id" value={x.id} />
              <ConfirmButton className="btn ghost" title={x.status === 'draft' ? L('Supprimer le brouillon', 'Delete draft') : L('Archiver', 'Archive')}
                message={x.status === 'draft' ? L(`Supprimer le brouillon ${x.code} — ${x.def.title} (v${x.version}) ?`, `Delete draft ${x.code} — ${x.def.title} (v${x.version})?`) : L(`Archiver ${x.code} — ${x.def.title} (v${x.version}) ? Il ne sera plus proposé pour de nouveaux dossiers ; les dossiers existants sont conservés.`, `Archive ${x.code} — ${x.def.title} (v${x.version})? It will no longer be offered for new requests; existing requests are kept.`)}>
                {x.status === 'draft' ? '🗑' : '⤓'}
              </ConfirmButton>
            </form>
          )}
          </div>
        );
      })}
    </>
  );
}
