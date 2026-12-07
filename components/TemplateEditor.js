'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import FormFiller from './FormFiller';
import { CertBadge } from './Badge';
import { saveTemplate, publishTemplate } from '@/lib/actions';
import { publishBlockers } from '@/lib/formlogic';

const TYPES = ['text', 'textarea', 'date', 'number', 'money', 'choice', 'yesno', 'checkbox', 'table', 'rating', 'file'];

export default function TemplateEditor({ id, status, initial, users }) {
  const [def, setDef] = useState(initial);
  const [tab, setTab] = useState('edit');
  const [msg, setMsg] = useState(null);
  const router = useRouter();
  const upd = (fn) => setDef((d) => { const c = structuredClone(d); fn(c); return c; });
  const issues = publishBlockers(def, users);

  async function save(publish) {
    const r = publish ? await publishTemplate(id, def) : await saveTemplate(id, def);
    if (r.error) setMsg({ error: r.error, issues: r.issues });
    else { setMsg({ ok: publish ? 'Modèle publié.' : 'Brouillon enregistré.' }); if (r.redirect) router.push(r.redirect); else router.refresh(); }
  }
  const wf = def.workflow;
  return (
    <>
      {def.analysis && <p className="small muted" style={{ marginTop: 0 }}>✦ Proposition générée par {def.analysis.provider} / {def.analysis.model} le {def.analysis.at.slice(0, 16).replace('T', ' ')} — à vérifier.</p>}
      {def.splitNote && <div className="notice">✂ {def.splitNote}</div>}
      {def.uncertainties?.length > 0 && (
        <div className="notice"><b>Points signalés par l’analyse :</b><ul style={{ margin: '6px 0 0' }}>{def.uncertainties.map((u, i) => <li key={i}>{u}</li>)}</ul></div>
      )}
      <div className="tabs">
        <button className={`btn ${tab === 'edit' ? '' : 'ghost'}`} onClick={() => setTab('edit')}>Édition</button>
        <button className={`btn ${tab === 'preview' ? '' : 'ghost'}`} onClick={() => setTab('preview')}>Prévisualisation</button>
        <button className={`btn ${tab === 'json' ? '' : 'ghost'}`} onClick={() => setTab('json')}>JSON</button>
      </div>

      {tab === 'preview' && <FormFiller key={JSON.stringify(def).length} def={def} preview />}
      {tab === 'json' && (
        <div className="card">
          <a className="btn dark" download={`${def.code}.json`} href={'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(def, null, 2))}>Télécharger le JSON</a>
          <pre style={{ whiteSpace: 'pre-wrap', fontSize: 12, maxHeight: 500, overflow: 'auto' }}>{JSON.stringify(def, null, 2)}</pre>
        </div>
      )}
      {tab === 'edit' && (
        <>
          <div className="card">
            <label className="f">Titre du formulaire</label>
            <input type="text" value={def.title} onChange={(e) => upd((d) => { d.title = e.target.value; })} />
          </div>
          {def.sections.map((s, si) => (
            <div className="card" key={s.id}>
              <h2>{s.title} {s.showIf && <span className="badge b-info">si {s.showIf.field} ∈ {s.showIf.in.join(', ')}</span>}</h2>
              {s.fields.map((f, fi) => (
                <div key={f.id} className="fieldrow" title={f.sourceText ? `Source : ${f.sourceText}` : ''}>
                  <div>
                    <input type="text" value={f.label} onChange={(e) => upd((d) => { d.sections[si].fields[fi].label = e.target.value; })} />
                    <div className="small muted" style={{ marginTop: 4 }}>
                      <CertBadge c={f.certainty} title={f.sourceText} /> {f.sourceText && <>« {f.sourceText} »</>}
                      {f.showIf && <span className="badge b-info" style={{ marginLeft: 6 }}>affiché si {f.showIf.field} = {f.showIf.in.join(' / ')}</span>}
                    </div>
                    {f.type === 'choice' && (
                      <div className="small" style={{ marginTop: 6, display: 'flex', gap: 8, alignItems: 'center' }}>
                        <input type="text" value={f.options.join(', ')} onChange={(e) => upd((d) => { d.sections[si].fields[fi].options = e.target.value.split(',').map((x) => x.trim()).filter(Boolean); })} />
                        <label style={{ whiteSpace: 'nowrap' }}><input type="checkbox" checked={!!f.multiple} onChange={(e) => upd((d) => { const x = d.sections[si].fields[fi]; x.multiple = e.target.checked; x.multipleConfirmed = true; })} /> multiple</label>
                        {f.multipleCertainty === 'incertain' && !f.multipleConfirmed && (
                          <button className="btn ghost" style={{ padding: '4px 8px' }} onClick={() => upd((d) => { d.sections[si].fields[fi].multipleConfirmed = true; })}>Confirmer</button>)}
                      </div>
                    )}
                  </div>
                  <select value={f.type} onChange={(e) => upd((d) => { d.sections[si].fields[fi].type = e.target.value; })}>{TYPES.map((x) => <option key={x}>{x}</option>)}</select>
                  <select value={f.required} style={f.required === 'indetermine' ? { borderColor: '#B45309', background: '#FFFBEB' } : {}}
                    onChange={(e) => upd((d) => { d.sections[si].fields[fi].required = e.target.value; })}>
                    <option value="obligatoire">Obligatoire</option><option value="facultatif">Facultatif</option><option value="indetermine">Indéterminé ?</option>
                  </select>
                  <button className="btn ghost" title="Supprimer" onClick={() => upd((d) => { d.sections[si].fields.splice(fi, 1); })}>✕</button>
                </div>
              ))}
              <button className="btn ghost small" onClick={() => upd((d) => { d.sections[si].fields.push({ id: `champ_${Date.now()}`, label: 'Nouveau champ', type: 'text', required: 'facultatif', certainty: 'explicite' }); })}>+ Ajouter un champ</button>
            </div>
          ))}

          <div className="card">
            <h2>Validation et circuit de signature</h2>
            <label className="f">Validateur du formulaire (avant toute signature) <CertBadge c={wf.validator.certainty} title={wf.validator.sourceText} /></label>
            <select value={wf.validator.userId || ''} onChange={(e) => upd((d) => { d.workflow.validator.userId = Number(e.target.value) || null; })}>
              <option value="">— à désigner —</option>
              {users.map((u) => <option key={u.id} value={u.id}>{u.name} — {u.email || 'e-mail manquant'}</option>)}
            </select>
            {wf.orderNote && <p className="small muted">{wf.orderNote}</p>}
            {wf.steps.map((st, i) => (
              <div key={i} className="fieldrow" style={{ gridTemplateColumns: '40px 1.2fr 1fr 1.6fr auto' }}>
                <b>{i + 1}.</b>
                <div><input type="text" value={st.role} onChange={(e) => upd((d) => { d.workflow.steps[i].role = e.target.value; })} />
                  <div className="small muted" style={{ marginTop: 4 }}><CertBadge c={st.certainty} title={st.sourceText} /> {st.name && `Word : ${st.name}`}</div></div>
                <select value={st.kind} onChange={(e) => upd((d) => { d.workflow.steps[i].kind = e.target.value; })}>
                  <option value="signature">Signature</option><option value="validation_signature">Validation + signature</option>
                </select>
                <select value={st.assignee === 'user' ? String(st.userId) : st.assignee || ''} onChange={(e) => upd((d) => {
                  const v = e.target.value, x = d.workflow.steps[i];
                  if (v === 'requester' || v === 'choose' || v === '') { x.assignee = v || null; delete x.userId; } else { x.assignee = 'user'; x.userId = Number(v); }
                })}>
                  <option value="">— à désigner —</option>
                  <option value="requester">Le demandeur</option>
                  <option value="choose">Désigné à la soumission</option>
                  {users.map((u) => <option key={u.id} value={u.id}>{u.name} — {u.email || 'e-mail manquant'}</option>)}
                </select>
                <span style={{ display: 'flex', gap: 4 }}>
                  <button className="btn ghost" disabled={i === 0} onClick={() => upd((d) => { const s = d.workflow.steps; [s[i - 1], s[i]] = [s[i], s[i - 1]]; })}>↑</button>
                  <button className="btn ghost" onClick={() => upd((d) => { d.workflow.steps.splice(i, 1); })}>✕</button>
                </span>
              </div>
            ))}
            <button className="btn ghost small" onClick={() => upd((d) => { d.workflow.steps.push({ role: 'Nouvelle étape', kind: 'signature', assignee: null, certainty: 'explicite' }); })}>+ Ajouter une étape</button>
            <label className="opts" style={{ marginTop: 14 }}>
              <input type="checkbox" checked={!!wf.confirmed} onChange={(e) => upd((d) => { d.workflow.confirmed = e.target.checked; })} />
              J’ai vérifié les étapes, leur ordre, leur nature et les destinataires.
            </label>
          </div>
        </>
      )}

      <div className="card">
        {issues.length > 0
          ? <div className="notice"><b>{issues.length} point(s) à confirmer avant publication :</b><ul style={{ margin: '6px 0 0' }}>{issues.map((x, i) => <li key={i}>{x}</li>)}</ul></div>
          : <p style={{ color: '#15803D', marginTop: 0 }}>✓ Tout est confirmé : le modèle peut être publié.</p>}
        {msg?.error && <div className="error-box">{msg.error}</div>}
        {msg?.ok && <p style={{ color: '#15803D' }}>{msg.ok}</p>}
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn ghost" onClick={() => save(false)}>{status === 'draft' ? 'Enregistrer le brouillon' : 'Créer une nouvelle version (brouillon)'}</button>
          {status === 'draft' && <button className="btn" disabled={issues.length > 0} onClick={() => save(true)}>Publier</button>}
        </div>
      </div>
    </>
  );
}
