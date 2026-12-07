import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/session';
import { getTemplate, listUsers } from '@/lib/db';
import TemplateEditor from '@/components/TemplateEditor';

export default async function TemplatePage({ params }) {
  await requireAdmin();
  const { id } = await params;
  const t = getTemplate(Number(id));
  if (!t) notFound();
  const users = listUsers().map(({ id, name, email, title }) => ({ id, name, email, title }));
  return (
    <>
      <div className="crumb">Workspace / Modèles / {t.code} v{t.version}</div>
      <h1>{t.def.title}</h1>
      <p className="sub">Source : {t.def.source} — état : {t.status === 'draft' ? 'brouillon' : t.status === 'published' ? 'publié' : 'archivé'}</p>
      <TemplateEditor id={t.id} status={t.status} initial={t.def} users={users} />
    </>
  );
}
