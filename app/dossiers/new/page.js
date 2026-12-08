import { requireProcessManager, getT } from '@/lib/session';
import { publishedTemplates } from '@/lib/templates';
import { getTemplate, listUsers } from '@/lib/db';
import FormFiller from '@/components/FormFiller';
import NewDocCard from '@/components/NewDocCard';
import { modelReady } from '@/lib/llm';
import { seedReferenceTemplates } from '@/lib/fill';

export default async function NewDossier({ searchParams }) {
  await requireProcessManager();
  seedReferenceTemplates();
  const { lang, t } = await getT();
  const L = (fr, en) => (lang === 'en' ? en : fr);
  const { template } = await searchParams;
  if (!template) {
    const ts = publishedTemplates();
    return (
      <>
        <div className="crumb">
          Workspace / {t('documents')} / {t('newDossier')}
        </div>
        <h1>{t('newDossier')}</h1>
        <p className="sub">
          {L(
            'Depuis un Word déjà rempli, avec l’IA, ou en saisie manuelle : le document s’ouvre ensuite dans le formulaire pour relecture.',
            'From a filled Word file, with AI, or by manual entry: the document then opens in the form for review.',
          )}
        </p>
        <NewDocCard
          lang={lang}
          aiReady={modelReady()}
          templates={ts.map(x => ({ id: x.id, code: x.code, title: x.def.title }))}
        />
      </>
    );
  }
  const tpl = getTemplate(Number(template));
  const users = listUsers().map(({ id, name, email, title }) => ({ id, name, email, title }));
  return (
    <>
      <div className="crumb">
        Workspace / {t('documents')} / {tpl.code} — {tpl.def.title}
      </div>
      <h1>{tpl.def.title}</h1>
      <p className="sub">
        {L('Les champs marqués', 'Fields marked')} <span className="req">*</span>{' '}
        {L('sont obligatoires.', 'are required.')}
      </p>
      <FormFiller
        lang={lang}
        def={tpl.def}
        templateId={tpl.id}
        users={users}
        labels={{ saveDraft: t('saveDraft'), submit: t('submit') }}
      />
    </>
  );
}
