import { requireUser, getT } from '@/lib/session';
import SignaturePad from '@/components/SignaturePad';
export default async function Signatures() {
  const u = await requireUser();
  const { t } = await getT();
  return (
    <>
      <div className="crumb">Workspace / {t('signatures')}</div>
      <h1>{t('signatures')}</h1>
      <p className="sub">Dessinez votre signature une fois ; elle sera apposée sur les documents après saisie de votre mot de passe.</p>
      <SignaturePad current={u.signature} />
    </>
  );
}
