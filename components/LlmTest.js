'use client';
import { useState } from 'react';
import { testLlm } from '@/lib/actions';
export default function LlmTest() {
  const [r, setR] = useState(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="card">
      <h2>Tester la connexion</h2>
      <p className="small muted" style={{ marginTop: 0 }}>Envoie un mini-formulaire fictif au modèle enregistré.</p>
      <button className="btn dark" disabled={busy} onClick={async () => { setBusy(true); setR(await testLlm()); setBusy(false); }}>{busy ? 'Test en cours…' : 'Tester'}</button>
      {r?.ok && <p style={{ color: '#15803D' }}>✓ {r.ok}</p>}
      {r?.error && <div className="error-box" style={{ marginTop: 10 }}>{r.error}</div>}
    </div>
  );
}
