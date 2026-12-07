import Link from 'next/link';
import { requireUser, getT } from '@/lib/session';
import { publishedTemplates } from '@/lib/templates';
import { getTemplate, listUsers } from '@/lib/db';
import FormFiller from '@/components/FormFiller';

export default async function NewDossier({ searchParams }) {
  await requireUser();
  const { lang, t } = await getT();
  const L = (fr, en) => (lang === 'en' ? en : fr);
  const { template } = await searchParams;
  if (!template) {
    const ts = publishedTemplates();
    return (
      <>
        <div className="crumb">Workspace / {t('documents')} / {t('newDossier')}</div>
        <h1>{t('newDossier')}</h1>
        <p className="sub">{L('Choisissez un formulaire publié.', 'Choose a published form.')}</p>
        {ts.length === 0 && <p className="muted">{L('Aucun modèle publié pour l’instant.', 'No published template yet.')}</p>}
        {ts.map((x) => <Link key={x.id} className="row" href={`/dossiers/new?template=${x.id}`}><span><b>{x.code}</b> — {x.def.title}</span><span className="muted small">v{x.version}</span></Link>)}
      </>
    );
  }
  const tpl = getTemplate(Number(template));
  const users = listUsers().map(({ id, name, email, title }) => ({ id, name, email, title }));
  return (
    <>
      <div className="crumb">Workspace / {t('documents')} / {tpl.code}</div>
      <h1>{tpl.def.title}</h1>
      <p className="sub">{L('Les champs marqués', 'Fields marked')} <span className="req">*</span> {L('sont obligatoires.', 'are required.')}</p>
      <FormFiller lang={lang} def={tpl.def} templateId={tpl.id} users={users} labels={{ saveDraft: t('saveDraft'), submit: t('submit') }} />
    </>
  );
}
