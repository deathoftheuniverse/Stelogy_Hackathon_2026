'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

// Trois façons de créer un document : Word déjà rempli, IA (description / pièces jointes), saisie manuelle.
// Dans tous les cas le résultat s'ouvre dans le formulaire, à relire et compléter avant soumission.
export default function NewDocCard({ templates, aiReady, lang = 'fr' }) {
  const L = (fr, en) => (lang === 'en' ? en : fr);
  const [tab, setTab] = useState('word');
  const [tpl, setTpl] = useState('');
  const [prompt, setPrompt] = useState('');
  const [files, setFiles] = useState([]);
  const [state, setState] = useState({});
  const ref = useRef();
  const router = useRouter();

  async function send(mode, fileList) {
    setState({ busy: true });
    const fd = new FormData();
    fd.append('mode', mode);
    if (tpl) fd.append('templateId', tpl);
    if (mode === 'ai') fd.append('prompt', prompt);
    for (const f of fileList) fd.append('files', f);
    const res = await fetch('/api/fill', { method: 'POST', body: fd });
    const j = await res.json();
    if (!res.ok) return setState({ error: j.error });
    if (j.items.length === 1 && !j.errors?.length && !j.items[0].autoPublished) return router.push(`/dossiers/${j.items[0].id}`);
    setState({ result: j });
    router.refresh();
  }

  const TabBtn = ({ id, children }) => <button className={`btn ${tab === id ? '' : 'ghost'}`} onClick={() => { setTab(id); setState({}); }}>{children}</button>;
  const tplSelect = (optional) => (
    <select value={tpl} onChange={(e) => setTpl(e.target.value)} style={{ maxWidth: 520 }}>
      <option value="">{optional ? L('— Reconnaître automatiquement (RH1, RH2…) —', '— Detect automatically (RH1, RH2…) —') : L('— Choisir un modèle —', '— Choose a template —')}</option>
      {templates.map((t) => <option key={t.id} value={t.id}>{t.code} — {t.title}</option>)}
    </select>
  );

  return (
    <div className="card newdoc">
      <h2>✦ {L('Nouveau document', 'New document')}</h2>
      <div className="tabs">
        <TabBtn id="word">⇪ {L('Depuis un Word rempli', 'From a filled Word file')}</TabBtn>
        <TabBtn id="ai">✦ {L('Avec l’IA', 'With AI')}</TabBtn>
        <TabBtn id="manual">✎ {L('Saisie manuelle', 'Manual entry')}</TabBtn>
      </div>
      {templates.length === 0 && tab !== 'word' && <div className="notice">{L('Aucun modèle publié : créez et publiez d’abord un modèle (menu Modèles).', 'No published template: create and publish a template first (Templates menu).')}</div>}

      {tab === 'word' && (
        <div className="drop">
          <div style={{ fontSize: 30 }}>⇪</div>
          <p style={{ fontWeight: 600, fontSize: 17, margin: '6px 0 4px' }}>{L('Importer un ou plusieurs formulaires Word déjà remplis', 'Import one or more filled Word forms')}</p>
          <p className="muted small" style={{ marginTop: 0 }}>{L('Les réponses sont reprises dans le modèle publié correspondant ; chaque valeur est marquée « à vérifier » si besoin. Lecture locale, sans IA : aucune donnée personnelle ne sort de l’application.', 'Answers are copied into the matching published template; each value is flagged “to check” when needed. Read locally, without AI: no personal data leaves the application.')}</p>
          <div style={{ margin: '8px 0' }}>{tplSelect(true)}</div>
          <input ref={ref} type="file" accept=".docx" multiple hidden onChange={(e) => { const f = [...e.target.files]; e.target.value = ''; if (f.length) send('word', f); }} />
          <button className="btn" disabled={state.busy} onClick={() => ref.current.click()}>{state.busy ? L('Lecture…', 'Reading…') : L('Choisir le(s) fichier(s) .docx', 'Choose .docx file(s)')}</button>
        </div>
      )}

      {tab === 'ai' && (
        <div>
          {!aiReady && <div className="notice">{L('Aucun modèle d’IA configuré (Paramètres → clé API). Le remplissage par IA sera disponible dès qu’une clé est renseignée.', 'No AI model configured (Settings → API key). AI filling becomes available once a key is set.')}</div>}
          <label className="f">{L('Modèle à remplir', 'Template to fill')}</label>
          {tplSelect(false)}
          <label className="f">{L('Décrivez la demande', 'Describe the request')}</label>
          <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder={L('Ex. : recrutement d’un ingénieur réseau en CDI à Paris, service Infrastructure, manager Nicolas Perrin, arrivée le 15/01/2027, 48 k€ fixe…', 'E.g.: hire a network engineer on a permanent contract in Paris, Infrastructure department, manager Nicolas Perrin, start 15/01/2027, €48k base…')} />
          <label className="f">{L('Pièces jointes (CV, contrat, e-mail… — .docx, .txt)', 'Attachments (CV, contract, e-mail… — .docx, .txt)')}</label>
          <input type="file" multiple accept=".docx,.txt,.md,.eml" onChange={(e) => setFiles([...e.target.files])} />
          <p className="small muted">{L('Le texte de la description et des pièces jointes est envoyé au modèle d’IA choisi dans Paramètres.', 'The description and attachments text is sent to the AI model chosen in Settings.')}</p>
          <button className="btn" disabled={state.busy || !aiReady || !tpl || (!prompt.trim() && !files.length)} onClick={() => send('ai', files)}>{state.busy ? L('Remplissage par l’IA…', 'AI is filling…') : L('Pré-remplir avec l’IA', 'Pre-fill with AI')}</button>
        </div>
      )}

      {tab === 'manual' && (
        <div>
          <p className="muted" style={{ marginTop: 0 }}>{L('Choisissez un modèle publié et remplissez-le vous-même.', 'Choose a published template and fill it in yourself.')}</p>
          {templates.map((t) => <a key={t.id} href={`/dossiers/new?template=${t.id}`} className="row"><span><b>{t.code}</b> — {t.title}</span><span>→</span></a>)}
        </div>
      )}

      {state.error && <div className="error-box" style={{ marginTop: 14, whiteSpace: 'pre-wrap' }}>{state.error}</div>}
      {state.result && (
        <div className="notice" style={{ marginTop: 14 }}>
          {state.result.items.map((it) => (
            <div key={it.id}><a href={`/dossiers/${it.id}`}>→ {it.code} — {it.title}</a> <span className="small muted">({it.counts.ok} {L('repris', 'copied')}, {it.counts.check} {L('à vérifier', 'to check')}, {it.counts.missing} {L('vides', 'empty')})</span>{it.autoPublished && <span className="badge b-info" style={{ marginLeft: 6 }}>{L('modèle publié automatiquement', 'template auto-published')}</span>}</div>
          ))}
          {state.result.errors?.map((e, i) => <div key={i} className="small" style={{ color: 'var(--error)' }}>{e}</div>)}
        </div>
      )}
    </div>
  );
}
