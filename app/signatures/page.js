import { requireUser, getT } from '@/lib/session';
import SignaturePad from '@/components/SignaturePad';
export default async function Signatures() {
  const u = await requireUser();
  const { lang, t } = await getT();
  const L = (fr, en) => (lang === 'en' ? en : fr);
  return (
    <>
      <div className="crumb">Workspace / {t('signatures')}</div>
      <h1>{t('signatures')}</h1>
      <p className="sub">{L('Dessinez votre signature une fois ; elle sera apposée sur les documents après saisie de votre mot de passe.', 'Draw your signature once; it will be applied to documents after you enter your password.')}</p>
      <SignaturePad lang={lang} current={u.signature} />
    </>
  );
}
