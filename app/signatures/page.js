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
      <p className="sub">
        {L(
          'Dessinez votre signature une fois ; votre mot de passe confirmera vos signatures dans l’application.',
          'Draw your signature once; your password will confirm signatures in the app.',
        )}
      </p>
      <SignaturePad lang={lang} current={u.signature} />
    </>
  );
}
