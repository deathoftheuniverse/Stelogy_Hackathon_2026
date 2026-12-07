import { db, sha256, getDossier, getUser } from '@/lib/db';
import DataView from '@/components/DataView';
import SignBox from '@/components/SignBox';
import DocHead from '@/components/DocHead';
import { getL } from '@/lib/session';

export const metadata = { referrer: 'no-referrer', robots: 'noindex' };

// Lien personnel reçu par e-mail : l'ouverture seule ne signe ni ne refuse.
export default async function SignPage({ params }) {
  const { token } = await params;
  const { lang, L } = await getL();
  // Le jeton n'est stocké que sous forme d'empreinte ; il est effacé après la décision.
  const step = db().prepare('SELECT * FROM steps WHERE token_hash = ?').get(sha256(token));
  const used = !step && db().prepare('SELECT 1 FROM settings WHERE key = ?').get('used:' + sha256(token));
  const wrap = (c) => <div style={{ maxWidth: 860, margin: '30px auto' }}><div className="logo" style={{ fontSize: 28, marginBottom: 16 }}>S<span style={{ color: 'var(--accent-t)' }}>t</span>elogy</div>{c}</div>;
  if (used) return wrap(<div className="card" style={{ borderColor: 'var(--success)' }}><b>✓ {L('Votre décision a été enregistrée.', 'Your decision has been recorded.')}</b><p className="muted small">{L('Ce lien ne peut plus être utilisé.', 'This link can no longer be used.')}</p></div>);
  if (!step || step.status !== 'invited') return wrap(<div className="error-box">{L('Ce lien n’est plus valide (déjà utilisé, révoqué ou inconnu).', 'This link is no longer valid (already used, revoked or unknown).')}</div>);
  if (new Date(step.token_expires) < new Date()) return wrap(<div className="error-box">{L('Ce lien a expiré. Demandez un nouvel envoi aux RH.', 'This link has expired. Ask HR to send a new one.')}</div>);
  const d = getDossier(step.dossier_id);
  const signer = getUser(step.user_id);
  return wrap(
    <>
      <h1>{d.frozen.title}</h1>
      <p className="sub">{L('Dossier', 'Request')} n°{d.id} · {L('version figée', 'frozen version')} · {L('empreinte', 'fingerprint')} <code>{d.frozen_hash.slice(0, 16)}…</code></p>
      <SignBox lang={lang} step={{ ...step }} def={d.frozen.def} token={token} hasSignature={!!signer.signature} signerName={signer.name} />
      <div className="paper"><DocHead code={d.frozen.code} title={d.frozen.title} /><DataView lang={lang} def={d.frozen.def} data={d.frozen.data} /></div>
    </>
  );
}
