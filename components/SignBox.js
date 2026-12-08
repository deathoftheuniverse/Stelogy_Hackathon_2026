'use client';
import SignatureDrawing from './SignatureDrawing';
import SignaturePassword from './SignaturePassword';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import FieldInput from './FieldInput';
import { decideStep } from '@/lib/actions';

export default function SignBox({ step, def, token, hasSignature, signerName, lang = 'fr' }) {
  const L = (fr, en) => (lang === 'en' ? en : fr);
  const tplStep = def.workflow.steps[step.ord - 1] || {};
  const [drawing, setDrawing] = useState(null);
  const [pw, setPw] = useState('');
  const [reason, setReason] = useState('');
  const [dec, setDec] = useState({});
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  async function go(decision) {
    setBusy(true);
    const r = await decideStep({
      stepId: step.id,
      token,
      password: pw,
      drawing,
      decision,
      decisionData: dec,
      reason,
    });
    setBusy(false);
    if (r.error) setMsg({ error: r.error });
    else {
      setMsg({
        ok:
          decision === 'sign'
            ? L('Signature enregistrée. Merci !', 'Signature recorded. Thank you!')
            : L('Refus enregistré.', 'Refusal recorded.'),
      });
      if (!token) router.replace('/dossiers');
    }
  }
  const yn = (tplStep.decisionFields || []).filter(f => f.type === 'yesno');
  const refusing = yn.some(f => dec[f.id] === 'non');
  const approving = !refusing && yn.length > 0 && yn.every(f => dec[f.id] === 'oui');
  if (msg?.ok)
    return (
      <div className="card" style={{ borderColor: 'var(--success)' }}>
        <b>{msg.ok}</b>
      </div>
    );
  return (
    <div className="card" style={{ borderColor: 'var(--primary)', borderWidth: 2 }}>
      <h2>
        {L('Votre décision', 'Your decision')} — {step.role}
      </h2>
      <p className="small">
        {signerName
          ? L(`Signataire attendu : ${signerName}. `, `Expected signer: ${signerName}. `)
          : ''}
        {L('Action attendue :', 'Expected action:')}{' '}
        <b>
          {step.kind === 'validation_signature'
            ? L('valider et signer', 'approve and sign')
            : L('signer', 'sign')}
        </b>{' '}
        {L('la version figée ci-dessous.', 'the frozen version below.')}
        {L(
          '« Signer » enregistre votre décision et déclenche l’invitation suivante. « Refuser » arrête le circuit : la version est archivée comme refusée avec votre commentaire et le dossier revient au RH en brouillon.',
          '“Sign” records your decision and triggers the next invitation. “Refuse” stops the workflow: the version is archived as refused with your comment and the request goes back to HR as a draft.',
        )}
      </p>
      {(tplStep.decisionFields || []).map(f => (
        <div key={f.id}>
          <label className="f">{f.label}</label>
          <FieldInput
            lang={lang}
            f={f}
            value={dec[f.id]}
            onChange={(id, v) => setDec({ ...dec, [id]: v })}
          />
        </div>
      ))}
      {token && !refusing && (
        <>
          <label className="f">{L('Dessinez votre signature', 'Draw your signature')}</label>
          <SignatureDrawing lang={lang} onChange={setDrawing} />
        </>
      )}
      {!token && !refusing && (
        <>
          {!hasSignature && (
            <div className="notice">
              {L(
                'Vous n’avez pas encore de signature enregistrée.',
                'You have no saved signature yet.',
              )}{' '}
              <a href="/signatures">{L('Créez-la ici', 'Create it here')}</a>
              {L(', puis revenez sur cette page.', ', then come back to this page.')}
            </div>
          )}
          <SignaturePassword
            lang={lang}
            label={L('Mot de passe de signature', 'Signature password')}
            value={pw}
            onChange={setPw}
            autoComplete="current-password"
            recover={hasSignature}
          />
        </>
      )}
      {refusing && (
        <div className="notice" style={{ marginTop: 10 }}>
          {L(
            'Avis défavorable : la signature n’est pas possible. Indiquez le motif puis cliquez sur « Refuser ».',
            'Unfavourable opinion: signing is not possible. Give the reason, then click “Refuse”.',
          )}
        </div>
      )}
      {!approving && (
        <>
          <label className="f">
            {L(
              'Motif du refus (obligatoire en cas de refus)',
              'Reason for refusal (required to refuse)',
            )}
          </label>
          <input type="text" value={reason} onChange={e => setReason(e.target.value)} />
        </>
      )}
      {msg?.error && (
        <div className="error-box" style={{ marginTop: 10 }}>
          {msg.error}
        </div>
      )}
      <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
        {!refusing && (
          <button
            className="btn ok"
            disabled={busy || (token ? !drawing : !hasSignature || !pw)}
            onClick={() => go('sign')}
          >
            ✍ {L('Signer', 'Sign')}
          </button>
        )}
        {!approving && (
          <button
            className="btn danger"
            disabled={busy || !reason.trim()}
            onClick={() => go('refuse')}
          >
            ✕ {L('Refuser', 'Refuse')}
          </button>
        )}
      </div>
    </div>
  );
}
