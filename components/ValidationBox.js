'use client';
import { useState } from 'react';
import { validateDossier } from '@/lib/actions';

// Validation du formulaire : « Refuser » exige un motif (règle fixée par l'équipe — pas de refus non motivé).
export default function ValidationBox({
  id,
  lang = 'fr',
  approveLabel,
  rejectLabel,
  missingReason,
}) {
  const L = (fr, en) => (lang === 'en' ? en : fr);
  const [reason, setReason] = useState('');
  return (
    <form
      action={validateDossier}
      className="card"
      style={{ borderColor: 'var(--primary)', borderWidth: 2 }}
    >
      <h2>{L('Validation du formulaire', 'Form validation')}</h2>
      <p className="small muted">
        {L(
          'Aucune demande de signature n’est envoyée avant votre validation.',
          'No signature request is sent before your approval.',
        )}
      </p>
      <input type="hidden" name="id" value={id} />
      <label className="f">
        {L(
          'Motif du refus (obligatoire en cas de refus)',
          'Reason for rejection (required to reject)',
        )}
      </label>
      <input type="text" name="reason" value={reason} onChange={e => setReason(e.target.value)} />
      {missingReason && (
        <div className="error-box" style={{ marginTop: 10 }}>
          {L(
            'Indiquez un motif pour refuser le formulaire.',
            'Please give a reason to reject the form.',
          )}
        </div>
      )}
      <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
        <button className="btn ok" name="decision" value="approve">
          ✓ {approveLabel}
        </button>
        <button className="btn danger" name="decision" value="reject" disabled={!reason.trim()}>
          ✕ {rejectLabel}
        </button>
      </div>
    </form>
  );
}
