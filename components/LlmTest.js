'use client';
import { useState } from 'react';
import { testLlm } from '@/lib/actions';
export default function LlmTest({ lang = 'fr' }) {
  const L = (fr, en) => (lang === 'en' ? en : fr);
  const [r, setR] = useState(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="card">
      <h2>{L('Tester la connexion', 'Test the connection')}</h2>
      <p className="small muted" style={{ marginTop: 0 }}>
        {L(
          'Envoie un mini-formulaire fictif au modèle enregistré.',
          'Sends a small dummy form to the saved model.',
        )}
      </p>
      <button
        className="btn dark"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setR(await testLlm());
          setBusy(false);
        }}
      >
        {busy ? L('Test en cours…', 'Testing…') : L('Tester', 'Test')}
      </button>
      {r?.ok && <p style={{ color: 'var(--success)' }}>✓ {r.ok}</p>}
      {r?.error && (
        <div className="error-box" style={{ marginTop: 10 }}>
          {r.error}
        </div>
      )}
    </div>
  );
}
