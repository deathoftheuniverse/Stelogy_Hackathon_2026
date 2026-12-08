import { templateDefaults } from './formlogic';
import mammoth from 'mammoth';
import { db, tx, now, sha256, addEvent, listUsers } from './db';
import { bi } from './i18n';
import { publishedTemplates, prepareDef, createDraft } from './templates';
import { detectCodes, fillWithModel, loadReference } from './llm';
import { getSetting, setSetting } from './db';
import { extractForTemplate, coerceValue } from './extract';

// Crée un dossier brouillon pré-rempli (le demandeur le relit et le complète avant soumission).
export function createPrefilled(u, t, { data, assignees = {}, origin }) {
  const ts = now();
  const json = JSON.stringify({ ...templateDefaults(t.def), ...data });
  const id = tx(db_ => {
    const id = db_
      .prepare(
        'INSERT INTO dossiers (template_id, requester_id, status, data, assignees, version, origin, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)',
      )
      .run(
        t.id,
        u.id,
        'brouillon',
        json,
        JSON.stringify(assignees),
        1,
        JSON.stringify(origin),
        ts,
        ts,
      ).lastInsertRowid;
    db_
      .prepare(
        'INSERT INTO versions (dossier_id, version, data, hash, author_id, created_at) VALUES (?,?,?,?,?,?)',
      )
      .run(id, 1, json, sha256(json), u.id, ts);
    return id;
  });
  const src =
    origin.mode === 'word'
      ? bi(`le Word « ${origin.filename} »`, `the Word file “${origin.filename}”`)
      : null;
  const how =
    origin.mode === 'word'
      ? [
          `pré-rempli depuis le Word « ${origin.filename} »`,
          `pre-filled from the Word file “${origin.filename}”`,
        ]
      : [
          `pré-rempli par l’IA (${origin.model})${origin.files?.length ? ' à partir de : ' + origin.files.join(', ') : ''}`,
          `pre-filled by AI (${origin.model})${origin.files?.length ? ' from: ' + origin.files.join(', ') : ''}`,
        ];
  void src;
  addEvent(
    id,
    'creation',
    u,
    bi(
      `Dossier créé à partir de ${t.code} — ${t.def.title} (v${t.version}), ${how[0]}`,
      `Request created from ${t.code} — ${t.def.title} (v${t.version}), ${how[1]}`,
    ),
  );
  return id;
}

export async function docText(file) {
  const name = file.name;
  const buffer = Buffer.from(await file.arrayBuffer());
  if (/\.docx$/i.test(name)) {
    const html = (await mammoth.convertToHtml({ buffer })).value;
    const text = (await mammoth.extractRawText({ buffer })).value;
    return { name, html, text };
  }
  if (/\.(txt|md|csv|json|eml)$/i.test(name)) return { name, text: buffer.toString('utf8') };
  return { name, unsupported: true };
}

// Formulaire Word déjà rempli → un dossier par modèle publié reconnu (RH9 + RH10 dans le même fichier → 2 dossiers).
export function fromFilledWord(u, doc, templateId) {
  const published = publishedTemplates();
  let targets;
  if (templateId) targets = published.filter(t => t.id === Number(templateId));
  else {
    const headings = detectCodes(doc.text);
    const codes = headings.length
      ? headings
      : [...new Set([...doc.name.matchAll(/rh\s?(\d{1,2}(?:\.\d)?)/gi)].map(m => `RH${m[1]}`))];
    const missing = codes.filter(c => !published.some(t => t.code === c));
    if (missing.length)
      return {
        error: {
          fr: `Modèles à publier : ${missing.join(', ')}.`,
          en: `Publish these templates first: ${missing.join(', ')}.`,
        },
      };
    targets = codes.map(c => published.find(t => t.code === c));
  }
  if (!targets.length)
    return { error: { fr: 'Choisissez un modèle publié.', en: 'Choose a published template.' } };
  const users = listUsers();
  return {
    items: targets.map(t => {
      const r = extractForTemplate(t.def, doc.html, users);
      const origin = {
        mode: 'word',
        filename: doc.name,
        at: now(),
        report: r.report,
        signers: r.signers,
        decisionFields: r.decisionFields,
      };
      const id = createPrefilled(u, t, { data: r.data, assignees: r.assignees, origin });
      return { id, code: t.code, title: t.def.title, counts: count(r.report) };
    }),
  };
}

export async function fromAi(u, t, { prompt, docs }, L) {
  const r = await fillWithModel(t.def, { prompt, docs: docs.filter(d => d.text) }, L);
  const fields = t.def.sections.flatMap(s => s.fields);
  const data = {};
  const report = [];
  for (const f of fields) {
    if (f.type === 'file') {
      report.push({
        id: f.id,
        label: f.label,
        status: 'missing',
        note: 'pièce jointe : à ajouter',
      });
      continue;
    }
    const v = coerceValue(f, r.values[f.id]);
    if (v == null || (Array.isArray(v) && !v.length)) {
      report.push({ id: f.id, label: f.label, status: 'missing', note: null });
      continue;
    }
    data[f.id] = v;
    report.push({
      id: f.id,
      label: f.label,
      status: r.uncertain.includes(f.id) ? 'check' : 'ok',
      note: r.notes[f.id] || null,
    });
  }
  const origin = {
    mode: 'ai',
    model: r.model,
    prompt: prompt || null,
    files: docs.map(d => d.name),
    at: now(),
    report,
    signers: [],
  };
  const id = createPrefilled(u, t, { data, origin });
  return { items: [{ id, code: t.code, title: t.def.title, counts: count(report) }] };
}

const count = report => ({
  ok: report.filter(x => x.status === 'ok').length,
  check: report.filter(x => x.status === 'check').length,
  missing: report.filter(x => x.status === 'missing').length,
});
export { db };

export function seedReferenceTemplates() {
  tx(d => {
    if (getSetting('reference_drafts_reviewed_seed')) return;
    const empty =
      !getSetting('reference_seeded') && !d.prepare('SELECT 1 FROM templates LIMIT 1').get();
    setSetting('reference_drafts_reviewed_seed', now());
    const archived = d.prepare(
      "SELECT 1 FROM templates WHERE code = ? AND status = 'archived' AND json_extract(def, '$.autoPublished') IS NOT NULL",
    );
    const active = d.prepare(
      "SELECT 1 FROM templates WHERE code = ? AND status IN ('published', 'draft')",
    );
    for (const code of ['RH1', 'RH2', 'RH8', 'RH9', 'RH10']) {
      if (empty || (archived.get(code) && !active.get(code)))
        createDraft(prepareDef(loadReference(code)));
    }
  });
}
