'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
export default function UploadCard({ labels, lang = 'fr', bare }) {
  const L = (fr, en) => (lang === 'en' ? en : fr);
  const ref = useRef();
  const router = useRouter();
  const [state, setState] = useState({});
  async function onFile(e) {
    const f = e.target.files[0];
    if (!f) return;
    setState({ busy: true });
    const fd = new FormData();
    fd.append('file', f);
    const res = await fetch('/api/import', { method: 'POST', body: fd });
    const j = await res.json();
    e.target.value = '';
    if (!res.ok) return setState({ error: j.error });
    setState({ result: j });
    if (j.ids.length === 1 && !j.warning) router.push(`/templates/${j.ids[0]}`);
    else router.refresh();
  }
  const Wrap = bare
    ? ({ children }) => <>{children}</>
    : ({ children }) => (
        <div className="card">
          <h2>✦ {labels.title}</h2>
          {children}
        </div>
      );
  return (
    <Wrap>
      <div className="drop">
        <div style={{ fontSize: 32 }}>⇪</div>
        <p style={{ fontWeight: 600, fontSize: 18, margin: '8px 0 4px' }}>{labels.upload}</p>
        <p className="muted" style={{ marginTop: 0 }}>
          {labels.docx}
        </p>
        <input ref={ref} type="file" accept=".docx" hidden onChange={onFile} />
        <button className="btn" disabled={state.busy} onClick={() => ref.current.click()}>
          {state.busy
            ? L(
                'Analyse IA en cours… (jusqu’à 1–2 min)',
                'AI analysis in progress… (up to 1–2 min)',
              )
            : labels.select}
        </button>
        {state.error && (
          <div className="error-box" style={{ marginTop: 14 }}>
            {state.error}
          </div>
        )}
        {state.result && (
          <div className="notice" style={{ marginTop: 14, textAlign: 'left' }}>
            {state.result.split && (
              <p style={{ marginTop: 0 }}>
                <b>
                  {L(
                    `Ce document contient ${state.result.ids.length} formulaires.`,
                    `This document contains ${state.result.ids.length} forms.`,
                  )}
                </b>{' '}
                {L(
                  'Ils sont proposés séparément pour vérification :',
                  'They are proposed separately for review:',
                )}
              </p>
            )}
            {state.result.ids.map((id, i) => (
              <div key={id}>
                <a href={`/templates/${id}`}>
                  → {state.result.codes[i]}
                  {state.result.titles?.[i] ? ` — ${state.result.titles[i]}` : ''} (
                  {L('brouillon à vérifier', 'draft to review')})
                </a>
              </div>
            ))}
            <p className="small muted" style={{ marginBottom: 0 }}>
              {L('Analyse', 'Analysis')} :{' '}
              {state.result.mode === 'llm'
                ? `${L('IA', 'AI')} (${state.result.model})`
                : state.result.mode === 'manual'
                  ? L('reprise manuelle', 'manual review')
                  : L('propositions de référence', 'reference proposals')}
            </p>
            {state.result.warning && (
              <p className="small" style={{ color: 'var(--warning)', marginBottom: 0 }}>
                {state.result.warning}
              </p>
            )}
          </div>
        )}
      </div>
    </Wrap>
  );
}
