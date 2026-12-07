'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
export default function UploadCard({ labels }) {
  const ref = useRef();
  const router = useRouter();
  const [state, setState] = useState({});
  async function onFile(e) {
    const f = e.target.files[0];
    if (!f) return;
    setState({ busy: true });
    const fd = new FormData(); fd.append('file', f);
    const res = await fetch('/api/import', { method: 'POST', body: fd });
    const j = await res.json();
    e.target.value = '';
    if (!res.ok) return setState({ error: j.error });
    setState({ result: j });
    if (j.ids.length === 1 && !j.warning) router.push(`/templates/${j.ids[0]}`);
    else router.refresh();
  }
  return (
    <div className="card">
      <h2>✦ {labels.title}</h2>
      <div className="drop">
        <div style={{ fontSize: 32 }}>⇪</div>
        <p style={{ fontWeight: 600, fontSize: 18, margin: '8px 0 4px' }}>{labels.upload}</p>
        <p className="muted" style={{ marginTop: 0 }}>{labels.docx}</p>
        <input ref={ref} type="file" accept=".docx" hidden onChange={onFile} />
        <button className="btn" disabled={state.busy} onClick={() => ref.current.click()}>{state.busy ? 'Analyse IA en cours… (jusqu’à 1–2 min)' : labels.select}</button>
        {state.error && <div className="error-box" style={{ marginTop: 14 }}>{state.error}</div>}
        {state.result && (
          <div className="notice" style={{ marginTop: 14, textAlign: 'left' }}>
            {state.result.split && <p style={{ marginTop: 0 }}><b>Ce document contient {state.result.ids.length} formulaires.</b> Ils sont proposés séparément pour vérification :</p>}
            {state.result.ids.map((id, i) => <div key={id}><a href={`/templates/${id}`}>→ {state.result.codes[i]} (brouillon à vérifier)</a></div>)}
            <p className="small muted" style={{ marginBottom: 0 }}>Analyse : {state.result.mode === 'llm' ? `IA (${state.result.model})` : 'propositions de référence'}</p>
            {state.result.warning && <p className="small" style={{ color: '#B45309', marginBottom: 0 }}>{state.result.warning}</p>}
          </div>
        )}
      </div>
    </div>
  );
}
