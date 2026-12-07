'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import FieldInput from './FieldInput';
import { decideStep } from '@/lib/actions';

export default function SignBox({ step, def, token, hasSignature, signerName, lang = 'fr' }) {
  const L = (fr, en) => (lang === 'en' ? en : fr);
  const tplStep = def.workflow.steps[step.ord - 1] || {};
  const [pw, setPw] = useState('');
  const [reason, setReason] = useState('');
  const [dec, setDec] = useState({});
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  async function go(decision) {
    setBusy(true);
    const r = await decideStep({ stepId: step.id, token, password: pw, decision, decisionData: dec, reason });
    setBusy(false);
    if (r.error) setMsg({ error: r.error });
    else { setMsg({ ok: decision === 'sign' ? L('Signature enregistrée. Merci !', 'Signature recorded. Thank you!') : L('Refus enregistré.', 'Refusal recorded.') }); if (!token) router.refresh(); }
  }
  if (msg?.ok) return <div className="card" style={{ borderColor: 'var(--success)' }}><b>{msg.ok}</b></div>;
  return (
    <div className="card" style={{ borderColor: 'var(--primary)', borderWidth: 2 }}>
      <h2>{L('Votre décision', 'Your decision')} — {step.role}</h2>
      <p className="small">{signerName ? L(`Signataire attendu : ${signerName}. `, `Expected signer: ${signerName}. `) : ''}{L('Action attendue :', 'Expected action:')} <b>{step.kind === 'validation_signature' ? L('valider et signer', 'approve and sign') : L('signer', 'sign')}</b> {L('la version figée ci-dessous.', 'the frozen version below.')}
        {L('« Signer » appose votre signature enregistrée ; le niveau suivant démarre quand tous les signataires de votre niveau ont signé. « Refuser » arrête le circuit : la version est archivée comme refusée avec votre commentaire et le dossier revient au RH en brouillon.', '“Sign” applies your saved signature; the next level starts once every signer on your level has signed. “Refuse” stops the workflow: the version is archived as refused with your comment and the request goes back to HR as a draft.')}</p>
      {(tplStep.decisionFields || []).map((f) => (
        <div key={f.id}><label className="f">{f.label}</label><FieldInput lang={lang} f={f} value={dec[f.id]} onChange={(id, v) => setDec({ ...dec, [id]: v })} /></div>
      ))}
      {!hasSignature && <div className="notice">{L('Vous n’avez pas encore de signature enregistrée.', 'You have no saved signature yet.')} <a href="/signatures">{L('Créez-la ici', 'Create it here')}</a>{L(', puis revenez sur cette page.', ', then come back to this page.')}</div>}
      <label className="f">{L('Mot de passe de signature', 'Signature password')}</label>
      <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" />
      <label className="f">{L('Commentaire (obligatoire en cas de refus)', 'Comment (required if refusing)')}</label>
      <input type="text" value={reason} onChange={(e) => setReason(e.target.value)} />
      {msg?.error && <div className="error-box" style={{ marginTop: 10 }}>{msg.error}</div>}
      <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
        <button className="btn ok" disabled={busy || !hasSignature || !pw} onClick={() => go('sign')}>✍ {L('Signer', 'Sign')}</button>
        <button className="btn danger" disabled={busy} onClick={() => go('refuse')}>✕ {L('Refuser', 'Refuse')}</button>
      </div>
    </div>
  );
}
