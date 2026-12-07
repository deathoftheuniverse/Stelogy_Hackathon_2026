'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import FieldInput from './FieldInput';
import { matches, validate } from '@/lib/formlogic';
import { saveDossier } from '@/lib/actions';

export default function FormFiller({ def, templateId, dossierId, initial = {}, initialAssignees = {}, users = [], preview, labels, lang = 'fr' }) {
  const L = (fr, en) => (lang === 'en' ? en : fr);
  const [data, setData] = useState(initial);
  const [assignees, setAssignees] = useState(initialAssignees);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const onChange = (id, v) => { setData((d) => ({ ...d, [id]: v })); setErrors((e) => ({ ...e, [id]: undefined })); };

  async function go(submit) {
    if (preview) { const e = validate(def, data, lang); setErrors(e); if (!Object.keys(e).length) alert(L('Prévisualisation : le formulaire serait accepté.', 'Preview: the form would be accepted.')); return; }
    if (submit) { const e = validate(def, data, lang); if (Object.keys(e).length) { setErrors(e); return; } }
    setBusy(true);
    const r = await saveDossier({ dossierId, templateId, data, assignees, submit });
    setBusy(false);
    if (r.errors) setErrors(r.errors);
    else if (r.error) alert(r.error);
    else router.push(r.redirect);
  }

  const hiddenAttachmentErrors = def.sections.flatMap((section) => section.fields
    .filter((f) => f.type === 'file' && errors[f.id] && (!matches(section.showIf, data) || !matches(f.showIf, data)))
    .map((f) => ({ id: f.id, label: f.label, error: errors[f.id] })));
  const choose = def.workflow.steps.map((s, i) => [s, i]).filter(([s]) => s.assignee === 'choose');
  return (
    <div>
      {def.sections.filter((s) => matches(s.showIf, data)).map((s) => (
        <div className="card" key={s.id}>
          <h2>{s.title}</h2>
          {s.fields.filter((f) => matches(f.showIf, data)).map((f) => (
            <div key={f.id}>
              <label className="f">{f.label} {f.required === 'obligatoire' && <span className="req">*</span>}{f.required === 'indetermine' && <span className="badge b-warning" style={{ marginLeft: 6 }}>{L('obligatoire ?', 'required?')}</span>}</label>
              <FieldInput lang={lang} f={f} value={data[f.id]} onChange={onChange} />
              {errors[f.id] && <div className="err">{errors[f.id]}</div>}
            </div>
          ))}
        </div>
      ))}
      {choose.length > 0 && !preview && (
        <div className="card">
          <h2>{L('Signataires à désigner', 'Signers to assign')}</h2>
          {choose.map(([s, i]) => (
            <div key={i}>
              <label className="f">{s.role} <span className="req">*</span></label>
              <select value={assignees[i] || ''} onChange={(e) => setAssignees({ ...assignees, [i]: e.target.value })}>
                <option value="">— {L('choisir', 'choose')} —</option>
                {users.filter((u) => u.email).map((u) => <option key={u.id} value={u.id}>{u.name} ({u.title})</option>)}
              </select>
            </div>
          ))}
          {errors._assignees && <div className="err">{errors._assignees}</div>}
        </div>
      )}
      {hiddenAttachmentErrors.map((f) => <div key={f.id} className="err">{f.label} — {f.error}</div>)}
      {Object.values(errors).some(Boolean) && <div className="error-box">{L('Veuillez corriger les champs signalés.', 'Please correct the highlighted fields.')}</div>}
      <div style={{ display: 'flex', gap: 8 }}>
        {!preview && <button className="btn ghost" disabled={busy} onClick={() => go(false)}>{labels?.saveDraft || L('Enregistrer le brouillon', 'Save draft')}</button>}
        <button className="btn" disabled={busy} onClick={() => go(true)}>{preview ? L('Tester la validation', 'Test validation') : (labels?.submit || L('Soumettre', 'Submit'))}</button>
      </div>
    </div>
  );
}
