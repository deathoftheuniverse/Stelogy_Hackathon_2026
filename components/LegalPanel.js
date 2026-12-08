'use client';
import { useState } from 'react';

// Cadre légal du modèle : base légale (liens officiels vérifiés), mentions imprimées sur le formulaire,
// mots-clés de recherche ; bouton de revue par l'IA, avec ajout des champs manquants proposés.
export default function LegalPanel({ id, def, upd, aiReady, lang = 'fr' }) {
  const L = (fr, en) => (lang === 'en' ? en : fr);
  const [st, setSt] = useState({});
  const legal = def.legal;
  async function review() {
    setSt({ busy: true });
    const res = await fetch(`/api/templates/${id}/legal`, { method: 'POST' });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) return setSt({ error: j.error || res.statusText });
    upd(d => {
      d.legal = j.legal;
      d.keywords = j.legal.keywords;
    });
    setSt({ missing: j.missingFields, done: true });
  }
  function addMissing() {
    const ex = new Set(def.sections.flatMap(s => s.fields.map(f => f.id)));
    const slug = s =>
      String(s)
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '')
        .slice(0, 40) || 'champ';
    const TYPES = [
      'text',
      'textarea',
      'date',
      'number',
      'money',
      'choice',
      'yesno',
      'checkbox',
      'file',
    ];
    upd(d => {
      d.sections.push({
        id: `conformite_${Date.now() % 100000}`,
        title: L('Compléments réglementaires', 'Regulatory additions'),
        fields: st.missing.map(m => {
          let fid = slug(m.label);
          while (ex.has(fid)) fid += '_2';
          ex.add(fid);
          const type = TYPES.includes(m.type) ? m.type : 'text';
          return {
            id: fid,
            label: m.label,
            type,
            ...(type === 'choice' ? { options: ['Oui', 'Non'] } : {}),
            required: 'indetermine',
            certainty: 'deduit',
            sourceText: m.why,
          };
        }),
      });
    });
    setSt({ done: true, added: st.missing.length });
  }
  return (
    <div className="card legal-card">
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 10,
          flexWrap: 'wrap',
        }}
      >
        <h2 style={{ margin: 0 }}>
          ⚖ {L('Cadre légal et sources officielles', 'Legal basis and official sources')}
        </h2>
        <button
          className="btn ghost"
          disabled={!aiReady || st.busy}
          title={
            aiReady
              ? ''
              : L(
                  'Configurez un modèle d’IA dans Paramètres.',
                  'Configure an AI model in Settings.',
                )
          }
          onClick={review}
        >
          {st.busy
            ? L('Analyse en cours…', 'Reviewing…')
            : legal
              ? L('✦ Revoir avec l’IA', '✦ Review again with AI')
              : L('✦ Vérifier la conformité (IA)', '✦ Check compliance (AI)')}
        </button>
      </div>
      {!legal && !st.busy && (
        <p className="small muted">
          {L(
            'Aucune source rattachée. L’IA peut indiquer la base légale (Code du travail, RGPD…), les mentions obligatoires et les champs manquants.',
            'No source attached. AI can list the legal basis (Labour Code, GDPR…), mandatory notices and missing fields.',
          )}
        </p>
      )}
      {st.error && <div className="error-box">{st.error}</div>}
      {legal && (
        <>
          {legal.basis?.length > 0 && (
            <>
              <b className="small">{L('Base légale', 'Legal basis')}</b>
              <ul>
                {legal.basis.map((b, i) => (
                  <li key={i} className="small">
                    {b.label}
                    {b.ref && b.ref !== b.label && (
                      <>
                        {' '}
                        — <i>{b.ref}</i>
                      </>
                    )}
                    {b.source && <span className="muted"> ({b.source})</span>}{' '}
                    {b.url ? (
                      <a href={b.url} target="_blank" rel="noreferrer">
                        {b.verified
                          ? `✓ ${L('lien vérifié', 'checked link')}`
                          : L('lien (non vérifié)', 'link (unchecked)')}
                      </a>
                    ) : (
                      <a href={b.search} target="_blank" rel="noreferrer">
                        {L(
                          'rechercher sur le Code du travail numérique',
                          'search the Code du travail numérique',
                        )}
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
          {legal.mentions?.length > 0 && (
            <>
              <b className="small">
                {L('Mentions imprimées sur le formulaire', 'Notices printed on the form')}
              </b>
              <ul>
                {legal.mentions.map((m, i) => (
                  <li key={i} className="small">
                    {m}{' '}
                    <button
                      className="btn ghost"
                      style={{ padding: '0 6px' }}
                      title={L('Retirer', 'Remove')}
                      onClick={() =>
                        upd(d => {
                          d.legal.mentions.splice(i, 1);
                        })
                      }
                    >
                      ✕
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          {legal.notes && (
            <p className="small">
              <b>{L('Points d’attention', 'Points of attention')} :</b> {legal.notes}
            </p>
          )}
          {def.keywords?.length > 0 && (
            <p className="small muted">
              {L('Mots-clés de recherche', 'Search keywords')} : {def.keywords.join(', ')}
            </p>
          )}
          <p className="small muted" style={{ marginBottom: 0 }}>
            {L('Proposé par l’IA', 'Proposed by AI')}
            {legal.model ? ` (${legal.model})` : ''} —{' '}
            {L(
              'à vérifier par la RH ; la convention collective peut ajouter des règles.',
              'to be checked by HR; the collective agreement may add rules.',
            )}
          </p>
        </>
      )}
      {st.missing?.length > 0 && (
        <div className="notice" style={{ marginTop: 10 }}>
          <b>
            {L('Champs attendus absents du modèle', 'Expected fields missing from the template')}
          </b>
          <ul>
            {st.missing.map((m, i) => (
              <li key={i}>
                {m.label} <span className="muted">({m.type})</span> — {m.why}
              </li>
            ))}
          </ul>
          <button className="btn" onClick={addMissing}>
            {L(
              'Ajouter ces champs (section « Compléments réglementaires »)',
              'Add these fields (“Regulatory additions” section)',
            )}
          </button>
        </div>
      )}
      {st.added && (
        <p className="small">
          {st.added}{' '}
          {L('champ(s) ajouté(s). Relisez puis enregistrez.', 'field(s) added. Review, then save.')}
        </p>
      )}
      {st.done && !st.added && (
        <p className="small">
          {L(
            'Résultat ajouté au modèle : enregistrez pour le conserver.',
            'Result added to the template: save to keep it.',
          )}
        </p>
      )}
    </div>
  );
}
