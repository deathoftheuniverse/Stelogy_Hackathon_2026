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
  async function design() {
    setState({ busy: true });
    const res = await fetch('/api/template-ai', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt }) });
    const j = await res.json();
    if (!res.ok) return setState({ error: j.error });
    router.push(`/templates/${j.ids[0]}`);
  }
  const TabBtn = ({ id, children }) => <button className={`btn ${tab === id ? '' : 'ghost'}`} onClick={() => { setTab(id); setState({}); }}>{children}</button>;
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
          {!aiReady && <div className="notice">{L('Aucun modèle d’IA configuré (Paramètres → clé API).', 'No AI model configured (Settings → API key).')}</div>}
          <label className="f">{L('Décrivez le formulaire souhaité', 'Describe the form you need')}</label>
          <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} style={{ minHeight: 110 }} placeholder={L('Ex. : demande de télétravail — nom, service, jours souhaités (lundi…vendredi, 2 max), date de début, motif ; validation par le manager puis la DRH.', 'E.g.: remote-work request — name, department, requested days (Monday…Friday, max 2), start date, reason; approval by the manager then HR.')} />
          <button className="btn" style={{ marginTop: 10 }} disabled={state.busy || !aiReady || !prompt.trim()} onClick={design}>{state.busy ? L('Conception par l’IA… (jusqu’à 1–2 min)', 'AI is designing… (up to 1–2 min)') : L('Générer le modèle', 'Generate the template')}</button>
          {state.error && <div className="error-box" style={{ marginTop: 12 }}>{state.error}</div>}
        </div>
      )}
      {tab === 'manual' && (
        <form action={createBlankTemplate}>
          <p className="muted" style={{ marginTop: 0 }}>{L('Partir d’un modèle vierge : ajoutez sections, champs, options et circuit de signature dans le constructeur, puis publiez.', 'Start from a blank template: add sections, fields, options and the signature workflow in the builder, then publish.')}</p>
          <button className="btn">✎ {L('Créer un modèle vierge', 'Create a blank template')}</button>
        </form>
      )}
    </div>
  );
}
