'use client';
import { useState } from 'react';
export default function ProviderFields({ providers, initial, lang = 'fr' }) {
  const L = (fr, en) => (lang === 'en' ? en : fr);
  const [provider, setProvider] = useState(initial.provider);
  const [model, setModel] = useState(initial.model);
  const [baseUrl, setBaseUrl] = useState(initial.baseUrl);
  const p = providers[provider];
  function change(v) {
    setProvider(v);
    setModel(providers[v].models[0] || '');
    setBaseUrl(providers[v].defaultBaseUrl || '');
  }
  return (
    <>
      <label className="f">{L('Fournisseur', 'Provider')}</label>
      <select name="provider" value={provider} onChange={(e) => change(e.target.value)}>
        {Object.entries(providers).map(([k, v]) => <option key={k} value={k}>{lang === 'en' ? v.labelEn : v.label}</option>)}
      </select>
      {provider !== 'reference' && (
        <>
          <label className="f">{L('Modèle', 'Model')}</label>
          <input type="text" name="model" list="models" value={model} onChange={(e) => setModel(e.target.value)} />
          <datalist id="models">{p.models.map((m) => <option key={m} value={m} />)}</datalist>
          <div className="opts small" style={{ marginTop: 6 }}>{p.models.map((m) => (
            <button type="button" key={m} className={`btn ${m === model ? '' : 'ghost'}`} style={{ padding: '4px 10px' }} onClick={() => setModel(m)}>{m}</button>))}</div>
        </>
      )}
      {(provider === 'openai' || provider === 'ollama') && (
        <><label className="f">{L('URL de l’API', 'API URL')}</label><input type="text" name="baseUrl" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} /></>
      )}
    </>
  );
}
