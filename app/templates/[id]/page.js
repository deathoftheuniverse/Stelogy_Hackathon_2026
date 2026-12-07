import { notFound } from 'next/navigation';
import { requireAdmin, getL } from '@/lib/session';
import { getTemplate, listUsers } from '@/lib/db';
import TemplateEditor from '@/components/TemplateEditor';

export default async function TemplatePage({ params }) {
  await requireAdmin();
  const { lang, L } = await getL();
  const { id } = await params;
  const t = getTemplate(Number(id));
  if (!t) notFound();
  const users = listUsers().map(({ id, name, email, title }) => ({ id, name, email, title }));
  return (
    <>
      <div className="crumb">Workspace / {L('Modèles', 'Templates')} / {t.code} — {t.def.title} v{t.version}</div>
      <h1>{t.def.title}</h1>
      <p className="sub">Source : {t.def.source} — {L('état', 'status')} : {t.status === 'draft' ? L('brouillon', 'draft') : t.status === 'published' ? L('publié', 'published') : L('archivé', 'archived')}</p>
      <TemplateEditor lang={lang} id={t.id} status={t.status} initial={t.def} users={users} />
    </>
  );
}
