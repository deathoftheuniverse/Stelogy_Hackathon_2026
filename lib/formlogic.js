// Logique partagée client / serveur : conditions d'affichage et contrôle des réponses.
export function matches(cond, data) {
  if (!cond) return true;
  const v = data?.[cond.field];
  if (Array.isArray(v)) return v.some((x) => cond.in.includes(x));
  return cond.in.includes(v);
}

export function isEmpty(field, v) {
  if (v === undefined || v === null || v === '') return true;
  if (Array.isArray(v)) return v.length === 0;
  if (field.type === 'checkbox') return v !== true;
  if (field.type === 'table') return !Object.values(v).some((r) => Object.values(r || {}).some((x) => x));
  if (field.type === 'rating') return (field.rows || []).some((r) => !v[r]?.score);
  if (field.type === 'file') return !v.name;
  return false;
}

export function visibleFields(def, data) {
  const out = [];
  for (const s of def.sections) {
    if (!matches(s.showIf, data)) continue;
    for (const f of s.fields) if (matches(f.showIf, data)) out.push(f);
  }
  return out;
}

export function validate(def, data, lang = 'fr') {
  const errors = {};
  for (const f of visibleFields(def, data)) {
    const v = data?.[f.id];
    if (f.required === 'obligatoire' && isEmpty(f, v)) {
      errors[f.id] = lang === 'en' ? 'This field is required.' : 'Ce champ est obligatoire.';
      continue;
    }
    if (v && (f.type === 'number' || f.type === 'money') && isNaN(Number(String(v).replace(',', '.').replace(/\s/g, '')))) {
      errors[f.id] = lang === 'en' ? 'Please enter a number.' : 'Veuillez saisir un nombre.';
    }
    if (f.type === 'file' && v?.size > 5 * 1024 * 1024) errors[f.id] = lang === 'en' ? 'File too large (5 MB max).' : 'Fichier trop volumineux (5 Mo max).';
  }
  return errors;
}

// Points à confirmer avant publication d'un modèle.
export function publishBlockers(def, users, lang = 'fr') {
  const L = (fr, en) => (lang === 'en' ? en : fr);
  const issues = [];
  for (const s of def.sections) for (const f of s.fields) {
    if (f.required === 'indetermine') issues.push(L(`Champ « ${f.label} » : caractère obligatoire à décider.`, `Field “${f.label}”: decide whether it is required.`));
    if (f.type === 'choice' && f.multipleCertainty === 'incertain' && !f.multipleConfirmed) issues.push(L(`Champ « ${f.label} » : choix unique ou multiple à confirmer.`, `Field “${f.label}”: confirm single or multiple choice.`));
  }
  if (!def.sections.some((s) => s.fields.length)) issues.push(L('Ajoutez au moins un champ.', 'Add at least one field.'));
  if (!String(def.code || '').trim()) issues.push(L('Code du modèle à renseigner.', 'Enter a template code.'));
  const wf = def.workflow;
  const val = users.find((u) => u.id === wf.validator?.userId);
  if (!val) issues.push(L('Validateur du formulaire à désigner.', 'Assign a form validator.'));
  else if (!val.email) issues.push(L(`Validateur ${val.name} : adresse e-mail manquante.`, `Validator ${val.name}: missing e-mail address.`));
  wf.steps.forEach((st, i) => {
    if (!st.assignee) issues.push(L(`Étape ${i + 1} (${st.role}) : signataire à désigner.`, `Step ${i + 1} (${st.role}): assign a signer.`));
    if (st.assignee === 'user') {
      const u = users.find((x) => x.id === st.userId);
      if (!u) issues.push(L(`Étape ${i + 1} (${st.role}) : personne à choisir.`, `Step ${i + 1} (${st.role}): choose a person.`));
      else if (!u.email) issues.push(L(`Étape ${i + 1} (${st.role}) : adresse e-mail de ${u.name} manquante.`, `Step ${i + 1} (${st.role}): ${u.name}'s e-mail address is missing.`));
    }
  });
  if (!wf.confirmed) issues.push(L('Circuit (étapes, ordre, nature) à confirmer.', 'Confirm the workflow (steps, order, type).'));
  return issues;
}

export const STATUS = {
  brouillon: { fr: 'Brouillon', en: 'Draft', tone: 'muted' },
  en_attente_validation: { fr: 'En attente de validation', en: 'Awaiting validation', tone: 'warning' },
  validation_refusee: { fr: 'Validation refusée', en: 'Validation refused', tone: 'error' },
  en_signature: { fr: 'En attente de signature', en: 'Awaiting signature', tone: 'warning' },
  termine: { fr: 'Signé / terminé', en: 'Signed / completed', tone: 'success' },
  signature_refusee: { fr: 'Signature refusée', en: 'Signature refused', tone: 'error' },
  retour_rh: { fr: 'Refusé — retour RH (brouillon)', en: 'Refused — back to HR (draft)', tone: 'error' },
  annule: { fr: 'Annulé', en: 'Cancelled', tone: 'muted' },
};

// Niveau hiérarchique d'une étape (du bas vers le haut). Les étapes d'un même niveau sont signées
// en parallèle ; un niveau ne démarre qu'une fois le précédent entièrement signé.
// Sans niveau renseigné, chaque étape a son propre niveau (circuit séquentiel).
export function stepLevel(st, i) { const n = Number(st?.level); return Number.isFinite(n) && n > 0 ? n : i + 1; }
export function canEditDossier(d, u) {
  if (d.status === 'retour_rh') return u.role === 'admin';
  return d.requester_id === u.id && ['brouillon', 'validation_refusee'].includes(d.status);
}
