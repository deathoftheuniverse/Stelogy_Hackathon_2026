// Logique partagée client / serveur : conditions d'affichage et contrôle des réponses.
export function matches(cond, data) {
  if (!cond) return true;
  const v = data?.[cond.field];
  if (Array.isArray(v)) return v.some(x => cond.in.includes(x));
  return cond.in.includes(v);
}

export function isEmpty(field, v) {
  if (v === undefined || v === null || v === '') return true;
  if (Array.isArray(v)) return v.length === 0;
  if (field.type === 'checkbox') return v !== true;
  if (field.type === 'table')
    return !Object.values(v).some(r => Object.values(r || {}).some(x => x));
  if (field.type === 'rating') return (field.rows || []).some(r => !v[r]?.score);
  if (field.type === 'file') return !v.name;
  return false;
}

export function templateDefaults(def) {
  return Object.fromEntries(
    def.sections
      .flatMap(s => s.fields)
      .filter(f => f.type !== 'file' && f.defaultValue !== undefined)
      .map(f => [f.id, f.defaultValue]),
  );
}

export function visibleFields(def, data) {
  const out = [];
  for (const s of def.sections) {
    if (!matches(s.showIf, data)) continue;
    for (const f of s.fields) if (matches(f.showIf, data)) out.push(f);
  }
  return out;
}

const MAX_ATTACHMENT_BYTES = 5 * 1024 * 1024;
const FILE_HEADERS = {
  '.pdf': '%PDF-',
  '.docx': 'PK\x03\x04',
  '.jpg': '\xff\xd8\xff',
  '.jpeg': '\xff\xd8\xff',
  '.png': '\x89PNG\r\n\x1a\n',
};

export function validateAttachments(def, data, lang = 'fr') {
  const L = (fr, en) => (lang === 'en' ? en : fr);
  const errors = {};
  for (const section of def.sections)
    for (const field of section.fields) {
      const file = data?.[field.id];
      if (field.type !== 'file' || file == null) continue;
      const invalid = L('Fichier invalide ou incomplet.', 'Invalid or incomplete file.');
      const comma = typeof file.dataUrl === 'string' ? file.dataUrl.indexOf(',') : -1;
      const mime =
        comma > 0 &&
        /^data:([^;,]+);base64$/i.exec(file.dataUrl.slice(0, comma))?.[1].toLowerCase();
      if (typeof file.name !== 'string' || !file.name.trim() || !mime) {
        errors[field.id] = invalid;
        continue;
      }
      const base64 = file.dataUrl.slice(comma + 1);
      const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
      const size = (base64.length / 4) * 3 - padding;
      if (size > MAX_ATTACHMENT_BYTES) {
        errors[field.id] = L('Fichier trop volumineux (5 Mo max).', 'File too large (5 MB max).');
        continue;
      }
      if (
        size <= 0 ||
        size !== file.size ||
        base64.length % 4 ||
        !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)
      ) {
        errors[field.id] = invalid;
        continue;
      }
      const name = file.name.toLowerCase();
      const extension = name.slice(name.lastIndexOf('.'));
      const allowed = (field.accept || '')
        .toLowerCase()
        .split(',')
        .map(x => x.trim())
        .filter(Boolean);
      const validFormat =
        !allowed.length ||
        allowed.some(type =>
          type.startsWith('.')
            ? name.endsWith(type)
            : type.endsWith('/*')
              ? mime.startsWith(type.slice(0, -1))
              : mime === type,
        );
      const expectedHeader = FILE_HEADERS[extension];
      if (
        !validFormat ||
        (expectedHeader && !atob(base64.slice(0, 12)).startsWith(expectedHeader))
      ) {
        errors[field.id] = L('Format de fichier non accepté.', 'Unsupported file format.');
      }
    }
  return errors;
}

export function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function validate(def, data, lang = 'fr') {
  const errors = validateAttachments(def, data, lang);
  for (const f of visibleFields(def, data)) {
    const v = data?.[f.id];
    if (f.required === 'obligatoire' && isEmpty(f, v)) {
      errors[f.id] = lang === 'en' ? 'This field is required.' : 'Ce champ est obligatoire.';
      continue;
    }
    if (v && f.type === 'date' && !validDate(v)) {
      errors[f.id] =
        lang === 'en' ? 'Please enter a valid date.' : 'Veuillez saisir une date valide.';
    }
    if (
      v &&
      (f.type === 'number' || f.type === 'money') &&
      isNaN(Number(String(v).replace(',', '.').replace(/\s/g, '')))
    ) {
      errors[f.id] = lang === 'en' ? 'Please enter a number.' : 'Veuillez saisir un nombre.';
    }
  }
  return errors;
}

const validEmail = email =>
  typeof email === 'string' && /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email.trim());

// Points à confirmer avant publication d'un modèle.
export function publishBlockers(def, users, lang = 'fr') {
  const L = (fr, en) => (lang === 'en' ? en : fr);
  const issues = [];
  const fields = def.sections.flatMap(s => s.fields);
  for (const entry of [...def.sections, ...fields]) {
    if (
      entry.showIf &&
      (!fields.some(f => f.id === entry.showIf.field) || !entry.showIf.in.length)
    ) {
      issues.push(
        L('Condition à vérifier', 'Check condition') + ' — ' + (entry.label || entry.title),
      );
    }
  }
  for (const s of def.sections)
    for (const f of s.fields) {
      if (f.required === 'indetermine')
        issues.push(
          L(
            `Champ « ${f.label} » : caractère obligatoire à décider.`,
            `Field “${f.label}”: decide whether it is required.`,
          ),
        );
      if (f.type === 'choice' && !f.options?.length)
        issues.push(
          L(`Champ « ${f.label} » : ajoutez une option.`, `Field “${f.label}”: add an option.`),
        );
      if (f.type === 'choice' && f.multipleCertainty === 'incertain' && !f.multipleConfirmed)
        issues.push(
          L(
            `Champ « ${f.label} » : choix unique ou multiple à confirmer.`,
            `Field “${f.label}”: confirm single or multiple choice.`,
          ),
        );
    }
  if (!def.sections.some(s => s.fields.length))
    issues.push(L('Ajoutez au moins un champ.', 'Add at least one field.'));
  if (!String(def.code || '').trim())
    issues.push(L('Code du modèle à renseigner.', 'Enter a template code.'));
  const wf = def.workflow;
  const val = users.find(u => u.id === wf.validator?.userId);
  if (!val) issues.push(L('Validateur du formulaire à désigner.', 'Assign a form validator.'));
  else if (!validEmail(wf.validator.contactEmail ?? val.email))
    issues.push(
      L(
        `Validateur ${val.name} : adresse e-mail manquante.`,
        `Validator ${val.name}: missing e-mail address.`,
      ),
    );
  wf.steps.forEach((st, i) => {
    if (!st.assignee)
      issues.push(
        L(
          `Étape ${i + 1} (${st.role}) : signataire à désigner.`,
          `Step ${i + 1} (${st.role}): assign a signer.`,
        ),
      );
    if (st.assignee === 'user') {
      const u = users.find(x => x.id === st.userId);
      if (!u)
        issues.push(
          L(
            `Étape ${i + 1} (${st.role}) : personne à choisir.`,
            `Step ${i + 1} (${st.role}): choose a person.`,
          ),
        );
      else if (!validEmail(st.contactEmail ?? u.email))
        issues.push(
          L(
            `Étape ${i + 1} (${st.role}) : adresse e-mail de ${u.name} manquante.`,
            `Step ${i + 1} (${st.role}): ${u.name}'s e-mail address is missing.`,
          ),
        );
    }
  });
  if (!wf.confirmed)
    issues.push(
      L(
        'Circuit (étapes, ordre, nature) à confirmer.',
        'Confirm the workflow (steps, order, type).',
      ),
    );
  return issues;
}

export const STATUS = {
  brouillon: { fr: 'Brouillon', en: 'Draft', tone: 'muted' },
  en_attente_validation: {
    fr: 'En attente de validation',
    en: 'Awaiting validation',
    tone: 'warning',
  },
  validation_refusee: { fr: 'Validation refusée', en: 'Validation refused', tone: 'error' },
  en_signature: { fr: 'En attente de signature', en: 'Awaiting signature', tone: 'warning' },
  termine: { fr: 'Signé / terminé', en: 'Signed / completed', tone: 'success' },
  signature_refusee: { fr: 'Signature refusée', en: 'Signature refused', tone: 'error' },
  retour_rh: {
    fr: 'Refusé — retour RH (brouillon)',
    en: 'Refused — back to HR (draft)',
    tone: 'error',
  },
  annule: { fr: 'Annulé', en: 'Cancelled', tone: 'muted' },
};

// Circuit séquentiel (cahier des charges) : une étape = un rang, signée l'une après l'autre.
export function stepLevel(st, i) {
  return i + 1;
}
export function canEditDossier(d, u) {
  if (d.status === 'retour_rh') return d.requester_id === u.id && ['admin', 'hr'].includes(u.role);
  return d.requester_id === u.id && ['brouillon', 'validation_refusee'].includes(d.status);
}
