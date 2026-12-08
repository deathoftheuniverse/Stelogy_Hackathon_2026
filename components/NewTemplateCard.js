'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import UploadCard from './UploadCard';
import { createBlankTemplate } from '@/lib/actions';

// Trois façons de créer un modèle : analyse d'un Word, description à l'IA, constructeur manuel.
export default function NewTemplateCard({ labels, aiReady, lang = 'fr' }) {
  const L = (fr, en) => (lang === 'en' ? en : fr);
  const [tab, setTab] = useState('word');
  const [prompt, setPrompt] = useState('');
  const [state, setState] = useState({});
  const router = useRouter();
  const [legal, setLegal] = useState(true);
  // Étape 1 : modèles déjà existants et proches (évite les doublons). Étape 2 : génération.
  async function check() {
    setState({ checking: true });
    const res = await fetch('/api/template-ai/similar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt }),
    });
    const j = await res.json().catch(() => ({}));
    if (res.ok && j.results?.length) return setState({ similar: j.results, ai: j.ai });
    return design();
  }
  async function design() {
    setState({ busy: true });
    const res = await fetch('/api/template-ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, legal }),
    });
    const j = await res.json();
    if (!res.ok) return setState({ error: j.error });
    router.push(`/templates/${j.ids[0]}`);
  }
  const TabBtn = ({ id, children }) => (
    <button
      className={`btn ${tab === id ? '' : 'ghost'}`}
      onClick={() => {
        setTab(id);
        setState({});
      }}
    >
      {children}
    </button>
  );
  return (
    <div className="card">
      <h2>✦ {L('Nouveau modèle', 'New template')}</h2>
      <div className="tabs">
        <TabBtn id="word">⇪ {L('Importer un Word', 'Import a Word file')}</TabBtn>
        <TabBtn id="ai">✦ {L('Décrire à l’IA', 'Describe to AI')}</TabBtn>
        <TabBtn id="manual">✎ {L('Constructeur manuel', 'Manual builder')}</TabBtn>
      </div>
      {tab === 'word' && <UploadCard bare lang={lang} labels={labels} />}
      {tab === 'ai' && (
        <div>
          {!aiReady && (
            <div className="notice">
              {L(
                'Aucun modèle d’IA configuré (Paramètres → clé API).',
                'No AI model configured (Settings → API key).',
              )}
            </div>
          )}
          <label className="f">
            {L('Décrivez le formulaire souhaité', 'Describe the form you need')}
          </label>
          <textarea
            value={prompt}
            onChange={e => setPrompt(e.target.value)}
            style={{ minHeight: 110 }}
            placeholder={L(
              'Ex. : demande de télétravail — nom, service, jours souhaités (lundi…vendredi, 2 max), date de début, motif ; validation par le manager puis la DRH.',
              'E.g.: remote-work request — name, department, requested days (Monday…Friday, max 2), start date, reason; approval by the manager then HR.',
            )}
          />
          <label
            className="small"
            style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 8 }}
          >
            <input type="checkbox" checked={legal} onChange={e => setLegal(e.target.checked)} /> ⚖{' '}
            {L(
              'S’appuyer sur les sources officielles (Code du travail, Service-Public.fr, URSSAF, CNIL) : base légale, mentions obligatoires, liens vérifiés',
              'Ground in official sources (Code du travail, Service-Public.fr, URSSAF, CNIL): legal basis, mandatory notices, checked links',
            )}
          </label>
          <button
            className="btn"
            style={{ marginTop: 10 }}
            disabled={state.busy || state.checking || !aiReady || !prompt.trim()}
            onClick={check}
          >
            {state.checking
              ? L('Recherche de modèles proches…', 'Looking for similar templates…')
              : state.busy
                ? L('Conception par l’IA… (jusqu’à 1–2 min)', 'AI is designing… (up to 1–2 min)')
                : L('Générer le modèle', 'Generate the template')}
          </button>
          {state.similar && (
            <div className="similar">
              <b>{L('Des modèles proches existent déjà', 'Similar templates already exist')}</b>
              <p className="small muted" style={{ margin: '4px 0 8px' }}>
                {L(
                  'Réutilisez ou complétez un modèle existant plutôt que d’en créer un doublon.',
                  'Reuse or extend an existing template instead of creating a duplicate.',
                )}
                {state.ai?.used
                  ? ''
                  : ` ${L('(recherche floue, sans IA)', '(fuzzy search, no AI)')}`}
              </p>
              {state.similar.map(r => (
                <div key={r.id} className="row" style={{ marginBottom: 6 }}>
                  <span>
                    <b>{r.code}</b> — {r.title} <span className="muted small">v{r.version}</span>
                    {r.reason && (
                      <span className="small muted" style={{ display: 'block' }}>
                        ✦ {r.reason}
                      </span>
                    )}
                  </span>
                  <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <span className="badge b-muted">{r.score} %</span>
                    <a className="btn ghost" href={`/templates/${r.id}`}>
                      {L('Ouvrir', 'Open')}
                    </a>
                    {r.status === 'published' && (
                      <a className="btn ghost" href={`/dossiers/new?template=${r.id}`}>
                        {L('Utiliser', 'Use')}
                      </a>
                    )}
                  </span>
                </div>
              ))}
              <button className="btn dark" style={{ marginTop: 6 }} onClick={design}>
                {L('Aucun ne convient : générer quand même', 'None fits: generate anyway')}
              </button>
            </div>
          )}
          {state.error && (
            <div className="error-box" style={{ marginTop: 12 }}>
              {state.error}
            </div>
          )}
        </div>
      )}
      {tab === 'manual' && (
        <form action={createBlankTemplate}>
          <p className="muted" style={{ marginTop: 0 }}>
            {L(
              'Partir d’un modèle vierge : ajoutez sections, champs, options et circuit de signature dans le constructeur, puis publiez.',
              'Start from a blank template: add sections, fields, options and the signature workflow in the builder, then publish.',
            )}
          </p>
          <button className="btn">
            ✎ {L('Créer un modèle vierge', 'Create a blank template')}
          </button>
        </form>
      )}
    </div>
  );
}
