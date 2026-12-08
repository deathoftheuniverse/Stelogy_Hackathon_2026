import { notFound } from 'next/navigation';
import { requireProcessManager, getL } from '@/lib/session';
import { getTemplate, listUsers } from '@/lib/db';
import TemplateEditor from '@/components/TemplateEditor';
import ConfirmButton from '@/components/ConfirmButton';
import { deleteTemplate } from '@/lib/actions';
import { modelReady } from '@/lib/llm';

export default async function TemplatePage({ params }) {
  const manager = await requireProcessManager();
  const { lang, L } = await getL();
  const { id } = await params;
  const t = getTemplate(Number(id));
  if (!t) notFound();
  const users = listUsers().map(({ id, name, email, title }) => ({ id, name, email, title }));
  return (
    <>
      <div className="crumb">
        Workspace / {L('Modèles', 'Templates')} / {t.code} — {t.def.title} v{t.version}
      </div>
      <h1>{t.def.title}</h1>
      <p className="sub">
        Source : {t.def.source} — {L('état', 'status')} :{' '}
        {t.status === 'draft'
          ? L('brouillon', 'draft')
          : t.status === 'published'
            ? L('publié', 'published')
            : L('archivé', 'archived')}
      </p>
      {t.source_id && (
        <p>
          <a href={`/api/templates/${t.id}/source`}>
            {L('Télécharger le Word original', 'Download original Word document')}
          </a>
        </p>
      )}
      {t.status !== 'archived' && manager.role === 'admin' && (
        <form action={deleteTemplate} style={{ marginBottom: 12 }}>
          <input type="hidden" name="id" value={t.id} />
          <input type="hidden" name="back" value="1" />
          <ConfirmButton
            message={
              t.status === 'draft'
                ? L('Supprimer définitivement ce brouillon ?', 'Delete this draft permanently?')
                : L(
                    'Archiver ce modèle ? Il ne sera plus proposé pour de nouveaux dossiers.',
                    'Archive this template? It will no longer be offered for new requests.',
                  )
            }
          >
            {t.status === 'draft'
              ? `🗑 ${L('Supprimer le brouillon', 'Delete draft')}`
              : `⤓ ${L('Archiver le modèle', 'Archive template')}`}
          </ConfirmButton>
        </form>
      )}
      <TemplateEditor
        lang={lang}
        id={t.id}
        status={t.status}
        initial={t.def}
        users={users}
        aiReady={modelReady()}
      />
    </>
  );
}
