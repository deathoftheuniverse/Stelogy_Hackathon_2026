'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

// Trois façons de créer un document : Word déjà rempli, IA (description / pièces jointes), saisie manuelle.
// Dans tous les cas le résultat s'ouvre dans le formulaire, à relire et compléter avant soumission.
// Exemple de description affiché dans la zone de texte, adapté au formulaire choisi.
const EXAMPLES = {
  RH1: [
    'Ex. : recrutement d’un ingénieur réseau en CDI à Paris, service Infrastructure, manager Nicolas Perrin, remplacement de Julie Martin (départ le 31/12), arrivée le 15/01/2027, 48 k€ fixe + 10 % variable, statut cadre…',
    'E.g.: hire a network engineer on a permanent contract in Paris, Infrastructure department, manager Nicolas Perrin, replacing Julie Martin (leaving 31/12), start 15/01/2027, €48k base + 10% variable, executive status…',
  ],
  RH2: [
    'Ex. : entretien du 04/12/2026 avec Sarah Lemoine pour le poste de chargée de clientèle (CDI), bonne présentation, motivée, 3 ans d’expérience télécom ; avis favorable du manager ; offre 36 k€ fixe + 4 k€ variable…',
    'E.g.: interview on 04/12/2026 with Sarah Lemoine for the account manager role (permanent), good presentation, motivated, 3 years in telecoms; manager’s opinion favourable; offer €36k base + €4k variable…',
  ],
  RH8: [
    'Ex. : Thomas Girard, technicien support, passe responsable d’équipe au 01/02/2027 ; nouveau salaire 42 k€ (au lieu de 38 k€), statut cadre, rattaché à Christophe JARDIN, même site (Lyon)…',
    'E.g.: Thomas Girard, support technician, becomes team lead on 01/02/2027; new salary €42k (was €38k), executive status, reporting to Christophe JARDIN, same site (Lyon)…',
  ],
  RH9: [
    'Ex. : demande de formation « Cisco CCNA » pour Léa Dubois (technicienne réseau), 5 jours du 09 au 13/03/2027 chez Orsys Paris, coût 2 950 € HT, objectif : certification pour le projet SD-WAN…',
    'E.g.: training request “Cisco CCNA” for Léa Dubois (network technician), 5 days from 09 to 13/03/2027 at Orsys Paris, cost €2,950 excl. VAT, goal: certification for the SD-WAN project…',
  ],
  RH10: [
    'Ex. : évaluation de la formation « Excel avancé » suivie par Marc Petit les 18–19/11/2026 : contenu 4/5, formateur 5/5, organisation 3/5 ; acquis directement utiles pour les reportings mensuels…',
    'E.g.: evaluation of the “Advanced Excel” training attended by Marc Petit on 18–19/11/2026: content 4/5, trainer 5/5, organisation 3/5; skills directly useful for monthly reporting…',
  ],
};
function exampleFor(t, L) {
  const ex = t && EXAMPLES[t.code];
  if (ex) return L(ex[0], ex[1]);
  if (t)
    return L(
      `Ex. : décrivez la demande « ${t.title} » — qui est concerné, dates, montants, motifs… L’IA remplit les champs du modèle à partir de ce texte et des pièces jointes.`,
      `E.g.: describe the “${t.title}” request — who is concerned, dates, amounts, reasons… The AI fills the template fields from this text and the attachments.`,
    );
  return L(
    'Choisissez d’abord un modèle : un exemple de description adapté s’affichera ici.',
    'Choose a template first: a matching example description will appear here.',
  );
}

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
    if (j.items.length === 1 && !j.errors?.length) return router.push(`/dossiers/${j.items[0].id}`);
    setState({ result: j });
    router.refresh();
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
  const tplSelect = optional => (
    <select value={tpl} onChange={e => setTpl(e.target.value)} style={{ maxWidth: 520 }}>
      <option value="">
        {optional
          ? L('— Reconnaître automatiquement (RH1, RH2…) —', '— Detect automatically (RH1, RH2…) —')
          : L('— Choisir un modèle —', '— Choose a template —')}
      </option>
      {templates.map(t => (
        <option key={t.id} value={t.id}>
          {t.code} — {t.title}
        </option>
      ))}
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
      {templates.length === 0 && tab !== 'word' && (
        <div className="notice">
          {L(
            'Aucun modèle publié : créez et publiez d’abord un modèle (menu Modèles).',
            'No published template: create and publish a template first (Templates menu).',
          )}
        </div>
      )}

      {tab === 'word' && (
        <div className="drop">
          <div style={{ fontSize: 30 }}>⇪</div>
          <p style={{ fontWeight: 600, fontSize: 17, margin: '6px 0 4px' }}>
            {L(
              'Importer un ou plusieurs formulaires Word déjà remplis',
              'Import one or more filled Word forms',
            )}
          </p>
          <p className="muted small" style={{ marginTop: 0 }}>
            {L(
              'Les réponses sont reprises dans le modèle publié correspondant ; chaque valeur est marquée « à vérifier » si besoin. Lecture locale, sans IA : aucune donnée personnelle ne sort de l’application.',
              'Answers are copied into the matching published template; each value is flagged “to check” when needed. Read locally, without AI: no personal data leaves the application.',
            )}
          </p>
          <div style={{ margin: '8px 0' }}>{tplSelect(true)}</div>
          <input
            ref={ref}
            type="file"
            accept=".docx"
            multiple
            hidden
            onChange={e => {
              const f = [...e.target.files];
              e.target.value = '';
              if (f.length) send('word', f);
            }}
          />
          <button className="btn" disabled={state.busy} onClick={() => ref.current.click()}>
            {state.busy
              ? L('Lecture…', 'Reading…')
              : L('Choisir le(s) fichier(s) .docx', 'Choose .docx file(s)')}
          </button>
        </div>
      )}

      {tab === 'ai' && (
        <div>
          {!aiReady && (
            <div className="notice">
              {L(
                'Aucun modèle d’IA configuré (Paramètres → clé API). Le remplissage par IA sera disponible dès qu’une clé est renseignée.',
                'No AI model configured (Settings → API key). AI filling becomes available once a key is set.',
              )}
            </div>
          )}
          <label className="f">{L('Modèle à remplir', 'Template to fill')}</label>
          {tplSelect(false)}
          <label className="f">{L('Décrivez la demande', 'Describe the request')}</label>
          <textarea
            value={prompt}
            onChange={e => setPrompt(e.target.value)}
            placeholder={exampleFor(
              templates.find(t => String(t.id) === String(tpl)),
              L,
            )}
            rows={4}
          />
          <label className="f">
            {L(
              'Pièces jointes (CV, contrat, e-mail… — .docx, .txt)',
              'Attachments (CV, contract, e-mail… — .docx, .txt)',
            )}
          </label>
          <input
            type="file"
            multiple
            accept=".docx,.txt,.md,.eml"
            onChange={e => setFiles([...e.target.files])}
          />
          <p className="small muted">
            {L(
              'Le texte de la description et des pièces jointes est envoyé au modèle d’IA choisi dans Paramètres.',
              'The description and attachments text is sent to the AI model chosen in Settings.',
            )}
          </p>
          <button
            className="btn"
            disabled={state.busy || !aiReady || !tpl || (!prompt.trim() && !files.length)}
            onClick={() => send('ai', files)}
          >
            {state.busy
              ? L('Remplissage par l’IA…', 'AI is filling…')
              : L('Pré-remplir avec l’IA', 'Pre-fill with AI')}
          </button>
        </div>
      )}

      {tab === 'manual' && (
        <div>
          <p className="muted" style={{ marginTop: 0 }}>
            {L(
              'Choisissez un modèle publié et remplissez-le vous-même.',
              'Choose a published template and fill it in yourself.',
            )}
          </p>
          {templates.map(t => (
            <a key={t.id} href={`/dossiers/new?template=${t.id}`} className="row">
              <span>
                <b>{t.code}</b> — {t.title}
              </span>
              <span>→</span>
            </a>
          ))}
        </div>
      )}

      {state.error && (
        <div className="error-box" style={{ marginTop: 14, whiteSpace: 'pre-wrap' }}>
          {state.error}
        </div>
      )}
      {state.result && (
        <div className="notice" style={{ marginTop: 14 }}>
          {state.result.items.map(it => (
            <div key={it.id}>
              <a href={`/dossiers/${it.id}`}>
                → {it.code} — {it.title}
              </a>{' '}
              <span className="small muted">
                ({it.counts.ok} {L('repris', 'copied')}, {it.counts.check}{' '}
                {L('à vérifier', 'to check')}, {it.counts.missing} {L('vides', 'empty')})
              </span>
            </div>
          ))}
          {state.result.errors?.map((e, i) => (
            <div key={i} className="small" style={{ color: 'var(--error)' }}>
              {e}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
