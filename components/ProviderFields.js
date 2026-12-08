'use client';
import { useEffect, useState } from 'react';
import { listOllamaModels } from '@/lib/actions';

export default function ProviderFields({ providers, initial, lang = 'fr' }) {
  const L = (fr, en) => (lang === 'en' ? en : fr);
  const [provider, setProvider] = useState(initial.provider);
  const [model, setModel] = useState(initial.model);
  const [baseUrl, setBaseUrl] = useState(initial.baseUrl);
  // Ollama : suggestions = modèles réellement installés (GET /api/tags), pas une liste figée.
  const [ollama, setOllama] = useState({ loading: false, models: null, error: null });
  const p = providers[provider];

  async function refreshOllama(url = baseUrl, pickFirst = false) {
    setOllama({ loading: true, models: null, error: null });
    const r = await listOllamaModels(url);
    setOllama({ loading: false, models: r.models || null, error: r.error || null });
    if (pickFirst && r.models?.length) setModel(r.models[0]);
  }
  useEffect(() => {
    if (initial.provider === 'ollama') refreshOllama(initial.baseUrl);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function change(v) {
    setProvider(v);
    setModel(v === 'ollama' ? '' : providers[v].models[0] || '');
    setBaseUrl(providers[v].defaultBaseUrl || '');
    if (v === 'ollama') refreshOllama(providers[v].defaultBaseUrl, true);
  }

  const chips = provider === 'ollama' ? ollama.models || [] : p.models;
  const notInstalled =
    provider === 'ollama' &&
    ollama.models &&
    model &&
    !ollama.models.some(m => m === model || m === `${model}:latest`);
  return (
    <>
      <label className="f">{L('Fournisseur', 'Provider')}</label>
      <select name="provider" value={provider} onChange={e => change(e.target.value)}>
        {Object.entries(providers).map(([k, v]) => (
          <option key={k} value={k}>
            {lang === 'en' ? v.labelEn : v.label}
          </option>
        ))}
      </select>
      {(provider === 'openai' || provider === 'ollama') && (
        <>
          <label className="f">{L('URL de l’API', 'API URL')}</label>
          <input
            type="text"
            name="baseUrl"
            value={baseUrl}
            onChange={e => setBaseUrl(e.target.value)}
            onBlur={() => provider === 'ollama' && refreshOllama()}
          />
          {provider === 'ollama' && (
            <p className="small muted" style={{ marginTop: 4 }}>
              {L(
                '« /v1 » est ajouté automatiquement si besoin.',
                '"/v1" is added automatically if needed.',
              )}
            </p>
          )}
        </>
      )}
      {provider !== 'reference' && (
        <>
          <label className="f">{L('Modèle', 'Model')}</label>
          <input
            type="text"
            name="model"
            list="models"
            value={model}
            onChange={e => setModel(e.target.value)}
          />
          <datalist id="models">
            {chips.map(m => (
              <option key={m} value={m} />
            ))}
          </datalist>
          <div className="opts small" style={{ marginTop: 6, alignItems: 'center' }}>
            {chips.map(m => (
              <button
                type="button"
                key={m}
                className={`btn ${m === model ? '' : 'ghost'}`}
                style={{ padding: '4px 10px' }}
                onClick={() => setModel(m)}
              >
                {m}
              </button>
            ))}
            {provider === 'ollama' && (
              <button
                type="button"
                className="btn ghost"
                style={{ padding: '4px 10px' }}
                onClick={() => refreshOllama()}
                disabled={ollama.loading}
              >
                ↻{' '}
                {ollama.loading
                  ? L('Recherche…', 'Loading…')
                  : L('Modèles installés', 'Installed models')}
              </button>
            )}
          </div>
          {provider === 'ollama' && ollama.error && (
            <div className="error-box" style={{ marginTop: 8 }}>
              {ollama.error}
            </div>
          )}
          {provider === 'ollama' && ollama.models && !ollama.models.length && (
            <div className="error-box" style={{ marginTop: 8 }}>
              {L(
                'Aucun modèle installé dans Ollama. Exemple : « ollama pull qwen3:8b ».',
                'No model installed in Ollama. Example: "ollama pull qwen3:8b".',
              )}
            </div>
          )}
          {notInstalled && (
            <div className="error-box" style={{ marginTop: 8 }}>
              {L(
                `« ${model} » n’est pas installé : choisissez un modèle ci-dessus ou lancez « ollama pull ${model} ».`,
                `"${model}" is not installed: pick a model above or run "ollama pull ${model}".`,
              )}
            </div>
          )}
        </>
      )}
    </>
  );
}
