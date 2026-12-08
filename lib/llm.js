import fs from 'node:fs';
import path from 'node:path';
import Anthropic from '@anthropic-ai/sdk';
import { getSetting } from './db';

const FORMS_DIR = path.join(process.cwd(), 'data', 'forms');
// Fichiers de référence nommés « CODE - Titre.json » (ex. « RH9 - Demande de formation.json »).
export function referenceFile(code) {
  if (!fs.existsSync(FORMS_DIR)) return null;
  const files = fs.readdirSync(FORMS_DIR);
  const f =
    files.find(x => x.startsWith(`${code} - `) && x.endsWith('.json')) ||
    files.find(x => x === `${code}.json`);
  return f ? path.join(FORMS_DIR, f) : null;
}
export const loadReference = code =>
  JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ referenceFile(code), 'utf8'));

// ---------- Configuration (Paramètres) ----------
export const PROVIDERS = {
  anthropic: {
    label: 'Anthropic (Claude)',
    labelEn: 'Anthropic (Claude)',
    models: ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'],
    needsKey: true,
  },
  openai: {
    label: 'Compatible OpenAI (OpenAI, Mistral, Groq, LM Studio…)',
    labelEn: 'OpenAI-compatible (OpenAI, Mistral, Groq, LM Studio…)',
    models: ['gpt-5', 'mistral-large-latest'],
    needsKey: true,
    defaultBaseUrl: 'https://api.openai.com/v1',
  },
  ollama: {
    label: 'Ollama (local)',
    labelEn: 'Ollama (local)',
    models: [],
    needsKey: false,
    defaultBaseUrl: 'http://localhost:11434/v1',
  },
  reference: {
    label: 'Hors ligne : propositions de référence (5 formulaires)',
    labelEn: 'Offline: reference proposals (5 forms)',
    models: [],
    needsKey: false,
  },
};

// Ollama : l'API compatible OpenAI est sous /v1 ; l'API native (liste des modèles) à la racine.
export function ollamaRoot(url) {
  return (
    String(url || 'http://localhost:11434')
      .trim()
      .replace(/\/+$/, '')
      .replace(/\/v1$/, '')
      .replace(/\/api$/, '') || 'http://localhost:11434'
  );
}
export const ollamaV1 = url => `${ollamaRoot(url)}/v1`;

// Modèles réellement installés sur le serveur Ollama (GET /api/tags).
export async function ollamaModels(url, L = fr => fr) {
  const root = ollamaRoot(url);
  let res;
  try {
    res = await fetch(`${root}/api/tags`, { signal: AbortSignal.timeout(5000) });
  } catch {
    throw new Error(
      L(
        `Ollama ne répond pas sur ${root}. Lancez l’application Ollama (ou « ollama serve »).`,
        `Ollama is not responding at ${root}. Start the Ollama app (or "ollama serve").`,
      ),
    );
  }
  if (!res.ok)
    throw new Error(
      L(
        `${root} n’est pas un serveur Ollama (réponse ${res.status} sur /api/tags).`,
        `${root} is not an Ollama server (status ${res.status} on /api/tags).`,
      ),
    );
  const j = await res.json().catch(() => ({}));
  return (j.models || []).map(m => m.name || m.model).filter(Boolean);
}

export function getLlmConfig() {
  const saved = JSON.parse(getSetting('llm') || '{}');
  const provider = saved.provider || (process.env.ANTHROPIC_API_KEY ? 'anthropic' : 'reference');
  const envKey =
    provider === 'anthropic'
      ? process.env.ANTHROPIC_API_KEY
      : provider === 'openai'
        ? process.env.OPENAI_API_KEY
        : '';
  return {
    provider,
    model: saved.model || PROVIDERS[provider]?.models[0] || '',
    baseUrl:
      provider === 'ollama'
        ? ollamaV1(saved.baseUrl)
        : saved.baseUrl || PROVIDERS[provider]?.defaultBaseUrl || '',
    apiKey: saved.apiKey || envKey || '',
    keySource: saved.apiKey ? 'settings' : envKey ? 'env' : 'none',
    fallback: saved.fallback !== false,
  };
}

// Repère les formulaires de référence présents dans le texte (« Rh9 – … », « Rh10 – … »).
export function detectCodes(text) {
  const found = [];
  for (const m of text.matchAll(/\bRh\s?(\d{1,2})\s*[-–]/gi)) {
    const code = `RH${m[1]}`;
    if (!found.includes(code)) found.push(code);
  }
  return found;
}

// ---------- Prompt ----------
const SYSTEM = `Tu es un assistant RH. Tu analyses un formulaire RH Word (fourni en HTML : titres, paragraphes, tableaux) et tu proposes sa version web structurée en JSON, pour qu'un administrateur la vérifie.

Règles :
- Le document peut être un exemplaire déjà rempli : propose la structure vierge (libellés, types, options) et ignore les valeurs saisies (noms, dates, montants, cases cochées).
- Un document peut contenir plusieurs formulaires (plusieurs titres « RhN – … » ou parties indépendantes) : propose-les séparément dans "forms", sans les fusionner. Dans ce cas, ajoute à chacun "splitNote".
- Pour chaque champ : "required" = "obligatoire" | "facultatif" | "indetermine" ; "certainty" = "explicite" (écrit dans le document) | "deduit" (ta déduction) | "incertain" ; "sourceText" = le passage source exact. Une déduction n'est pas un fait : si le document ne dit rien, utilise "indetermine".
- Types : text, textarea, date, number, money, choice (avec "options" et "multiple" true/false ; si on ne sait pas si les cases sont cumulables, mets "multipleCertainty": "incertain"), yesno, checkbox, table ("rows", "columns"), rating ("rows", "scale", "withRemarks"), file ("accept").
- Champs conditionnels (« Si oui… », « Autre : préciser », « Durée » d'un CDD…) : "showIf": {"field": "<id du champ déclencheur>", "in": ["<valeur>"]}. Les valeurs d'un yesno sont "oui" / "non". Une section entière peut aussi avoir "showIf".
- Circuit : "workflow": {"validator": {"role", "name", "email", "certainty", "sourceText"}, "steps": [{"order", "role", "name", "email", "kind": "signature" | "validation_signature", "certainty", "sourceText", "decisionFields": [champs remplis par le signataire, ex. « Favorable ? », « Prévu au budget »]}], "orderCertainty", "orderNote"}.
- Les noms présents dans le document sont des valeurs initiales. N'invente JAMAIS d'adresse e-mail : "email": null si elle n'apparaît pas dans le document. L'ordre visuel des signatures est une proposition ("deduit"), pas un fait.
- "uncertainties" : liste des points que l'administrateur doit confirmer.
- Identifiants de champs en snake_case, uniques dans le formulaire. "code" = le code du document (ex. "RH3") s'il existe.

Réponds UNIQUEMENT par un objet JSON {"forms": [ ... ]}, sans texte autour ni balises Markdown.`;

function userPrompt(html, filename) {
  const example = fs.readFileSync(/*turbopackIgnore: true*/ referenceFile('RH1'), 'utf8');
  return `Exemple de format attendu pour UN formulaire (un autre document, à ne pas recopier) :\n${example}\n\n---\nFichier à analyser : ${filename}\n\n${html}`;
}

function parseJson(text) {
  const s = text.indexOf('{'),
    e = text.lastIndexOf('}');
  if (s < 0 || e < s) throw new Error('Réponse du modèle sans JSON exploitable.');
  return JSON.parse(text.slice(s, e + 1));
}

// ---------- Appels aux modèles ----------
async function callAnthropic(cfg, system, user) {
  const client = new Anthropic(cfg.apiKey ? { apiKey: cfg.apiKey } : {});
  const params = {
    model: cfg.model,
    max_tokens: 32000,
    system,
    output_config: { effort: 'medium' },
    messages: [{ role: 'user', content: user }],
  };
  // Repli serveur en cas de refus (Opus / Sonnet) ; non proposé pour Haiku.
  const withFallback = !cfg.model.includes('haiku');
  const stream = withFallback
    ? client.beta.messages.stream({
        ...params,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
      })
    : client.messages.stream(params);
  const msg = await stream.finalMessage();
  if (msg.stop_reason === 'refusal') throw new Error('Analyse refusée par le modèle.');
  if (msg.stop_reason === 'max_tokens')
    throw new Error('Réponse du modèle tronquée (document trop long).');
  return msg.content
    .filter(b => b.type === 'text')
    .map(b => b.text)
    .join('');
}

async function callOpenAICompatible(cfg, system, user, L = fr => fr) {
  if (cfg.provider === 'ollama') {
    const installed = await ollamaModels(cfg.baseUrl, L);
    const want = cfg.model.includes(':') ? cfg.model : `${cfg.model}:latest`;
    if (!cfg.model)
      throw new Error(
        L('Aucun modèle Ollama choisi dans Paramètres.', 'No Ollama model chosen in Settings.'),
      );
    if (!installed.includes(cfg.model) && !installed.includes(want)) {
      throw new Error(
        installed.length
          ? L(
              `Le modèle « ${cfg.model} » n’est pas installé dans Ollama. Installés : ${installed.join(', ')}. Choisissez-en un, ou lancez « ollama pull ${cfg.model} ».`,
              `Model "${cfg.model}" is not installed in Ollama. Installed: ${installed.join(', ')}. Pick one, or run "ollama pull ${cfg.model}".`,
            )
          : L(
              `Aucun modèle installé dans Ollama. Lancez « ollama pull ${cfg.model} » puis réessayez.`,
              `No model installed in Ollama. Run "ollama pull ${cfg.model}" and try again.`,
            ),
      );
    }
    cfg = { ...cfg, baseUrl: ollamaV1(cfg.baseUrl) };
  }
  const body = {
    model: cfg.model,
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    response_format: { type: 'json_object' },
  };
  const res = await fetch(cfg.baseUrl.replace(/\/$/, '') + '/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(300_000),
  });
  if (!res.ok)
    throw new Error(`Le modèle a répondu ${res.status} : ${(await res.text()).slice(0, 200)}`);
  const j = await res.json();
  return j.choices?.[0]?.message?.content || '';
}

export async function callRaw(cfg, system, user, L) {
  if (cfg.provider === 'anthropic') return callAnthropic(cfg, system, user);
  return callOpenAICompatible(cfg, system, user, L);
}
export async function callModel(cfg, html, filename, L) {
  return callRaw(cfg, SYSTEM, userPrompt(html, filename), L);
}

// Un modèle d'IA est-il utilisable (fournisseur choisi + clé si nécessaire) ?
export function modelReady(cfg = getLlmConfig()) {
  if (cfg.provider === 'reference') return false;
  if (
    PROVIDERS[cfg.provider]?.needsKey &&
    !cfg.apiKey &&
    !(cfg.provider === 'anthropic' && process.env.ANTHROPIC_AUTH_TOKEN)
  )
    return false;
  return true;
}
export { parseJson };

// Création d'un modèle à partir d'une description libre (pas de document Word).
export async function designFromPrompt(prompt, L = fr => fr, extraRules = '') {
  const cfg = getLlmConfig();
  if (!modelReady(cfg))
    throw new Error(
      L(
        'Aucun modèle d’IA configuré : choisissez-en un dans Paramètres (clé API).',
        'No AI model configured: choose one in Settings (API key).',
      ),
    );
  const example = fs.readFileSync(/*turbopackIgnore: true*/ referenceFile('RH1'), 'utf8');
  const user = `Exemple de format attendu pour UN formulaire (à ne pas recopier) :\n${example}\n\n---\nIl n'y a pas de document Word : conçois le formulaire à partir de cette description de l'administrateur RH. Les champs que tu proposes sont des déductions ("certainty": "deduit"), sauf ce que la description dit explicitement ("explicite"). "sourceText" = le passage de la description concerné.\n\n${extraRules ? `\n\n${extraRules}` : ''}\n\nDescription :\n${prompt}`;
  const raw = await callRaw(cfg, SYSTEM, user, L);
  const json = parseJson(raw);
  const at = new Date().toISOString();
  return (Array.isArray(json.forms) ? json.forms : [json]).map((f, i) => ({
    ...normalizeForm(f, prompt, 'description', i),
    ...(f.legal ? { legal: f.legal } : {}),
    source: L('Description (IA)', 'Description (AI)'),
    analysis: { provider: cfg.provider, model: cfg.model, at },
  }));
}

// Remplissage d'un modèle publié par l'IA, à partir d'une description et/ou de pièces jointes (CV, contrat…).
const FILL_SYSTEM = `Tu es un assistant RH. On te donne la définition JSON d'un formulaire RH (champs avec id, libellé, type, options) et des informations : une description libre et/ou le texte de documents joints (CV, contrat, courriel…).
Remplis uniquement les champs pour lesquels l'information est présente. N'invente rien : si une information manque, n'inclus pas le champ.
Formats : date "AAAA-MM-JJ" ; number/money : nombre sans unité ; yesno : "oui" | "non" ; choice : une des options exactes (tableau d'options si "multiple") ; checkbox : true/false ; table : {"ligne": {"colonne": "valeur"}} ; rating : {"ligne": {"score": "option de l'échelle"}} ; text/textarea : chaîne.
Pour chaque champ rempli par déduction (non écrit tel quel), ajoute son id dans "uncertain" avec une courte raison dans "notes".
Réponds UNIQUEMENT par {"values": {...}, "uncertain": [ids], "notes": {"id": "raison"}}.`;
export async function fillWithModel(def, { prompt, docs }, L = fr => fr) {
  const cfg = getLlmConfig();
  if (!modelReady(cfg))
    throw new Error(
      L(
        'Le remplissage par IA nécessite un modèle configuré dans Paramètres (clé API). Sinon : importez un formulaire Word rempli, ou remplissez manuellement.',
        'AI filling needs a model configured in Settings (API key). Otherwise: import a filled Word form, or fill it in manually.',
      ),
    );
  const fields = def.sections
    .flatMap(s => s.fields)
    .filter(f => f.type !== 'file')
    .map(({ id, label, type, options, multiple, rows, columns, scale }) => ({
      id,
      label,
      type,
      ...(options ? { options, multiple: !!multiple } : {}),
      ...(rows ? { rows } : {}),
      ...(columns ? { columns } : {}),
      ...(scale ? { scale } : {}),
    }));
  const user =
    `Formulaire : ${def.title}\nChamps :\n${JSON.stringify(fields, null, 1)}\n\n` +
    (prompt ? `Description fournie par le RH :\n${prompt}\n\n` : '') +
    docs.map(d => `--- Document joint : ${d.name} ---\n${d.text.slice(0, 60000)}`).join('\n\n');
  const raw = await callRaw(cfg, FILL_SYSTEM, user, L);
  const j = parseJson(raw);
  return {
    values: j.values || {},
    uncertain: Array.isArray(j.uncertain) ? j.uncertain : [],
    notes: j.notes || {},
    model: `${cfg.provider} / ${cfg.model}`,
  };
}

// ---------- Contrôle de la proposition ----------
const TYPES = [
  'text',
  'textarea',
  'date',
  'number',
  'money',
  'choice',
  'yesno',
  'checkbox',
  'table',
  'rating',
  'file',
];
const REQ = ['obligatoire', 'facultatif', 'indetermine'];
const CERT = ['explicite', 'deduit', 'incertain'];
const slug = s =>
  String(s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 40) || 'champ';

export function normalizeForm(f, sourceText, filename, i) {
  const issues = [];
  const emailInDoc = e => e && sourceText.toLowerCase().includes(String(e).toLowerCase());
  const ids = new Set();
  const sections = (Array.isArray(f.sections) ? f.sections : [])
    .map((s, si) => ({
      id: s.id || `section_${si + 1}`,
      title: s.title || `Section ${si + 1}`,
      ...(s.showIf?.field
        ? { showIf: { field: s.showIf.field, in: [].concat(s.showIf.in ?? []) } }
        : {}),
      fields: (Array.isArray(s.fields) ? s.fields : []).map(x => {
        let id = slug(x.id || x.label);
        while (ids.has(id)) id += '_2';
        ids.add(id);
        const type = TYPES.includes(x.type) ? x.type : 'text';
        if (!TYPES.includes(x.type))
          issues.push(`Type « ${x.type} » inconnu pour « ${x.label} » : remplacé par texte.`);
        const out = {
          ...x,
          id,
          label: x.label || id,
          type,
          required: REQ.includes(x.required) ? x.required : 'indetermine',
          certainty: CERT.includes(x.certainty) ? x.certainty : 'incertain',
        };
        if (type === 'choice')
          out.options =
            Array.isArray(x.options) && x.options.length ? x.options.map(String) : ['Oui', 'Non'];
        if (type === 'table') {
          out.rows = x.rows?.length ? x.rows : ['Ligne 1'];
          out.columns = x.columns?.length ? x.columns : ['Valeur'];
        }
        if (type === 'rating') {
          out.rows = x.rows?.length ? x.rows : [out.label];
          out.scale = x.scale?.length ? x.scale : ['1', '2', '3', '4'];
        }
        if (x.showIf?.field)
          out.showIf = { field: x.showIf.field, in: [].concat(x.showIf.in ?? []) };
        return out;
      }),
    }))
    .filter(s => s.fields.length);
  // Conditions vers un champ inexistant : signalées et retirées.
  for (const s of sections)
    for (const fl of [s, ...s.fields]) {
      if (fl.showIf && !ids.has(fl.showIf.field)) {
        issues.push(`Condition sur un champ inconnu (${fl.showIf.field}) retirée.`);
        delete fl.showIf;
      }
    }
  const wf = f.workflow || {};
  const cleanEmail = p => {
    if (p?.email && !emailInDoc(p.email)) {
      issues.push(`Adresse ${p.email} absente du document : retirée.`);
      return null;
    }
    return p?.email || null;
  };
  const steps = (Array.isArray(wf.steps) ? wf.steps : []).map((st, k) => ({
    ...st,
    order: k + 1,
    role: st.role || `Étape ${k + 1}`,
    name: st.name || null,
    email: cleanEmail(st),
    kind: st.kind === 'validation_signature' ? 'validation_signature' : 'signature',
    certainty: CERT.includes(st.certainty) ? st.certainty : 'incertain',
    decisionFields: (st.decisionFields || []).map(x => ({
      ...x,
      id: slug(x.id || x.label),
      type: TYPES.includes(x.type) ? x.type : 'checkbox',
    })),
  }));
  if (!sections.length) throw new Error('Le modèle n’a proposé aucun champ exploitable.');
  return {
    code: String(f.code || `DOC${i + 1}`)
      .toUpperCase()
      .replace(/\s/g, ''),
    title: f.title || filename.replace(/\.docx$/i, ''),
    source: filename,
    linkedForms: f.linkedForms || [],
    ...(f.splitNote ? { splitNote: f.splitNote } : {}),
    sections,
    workflow: {
      validator: {
        role: wf.validator?.role || 'Gestionnaire RH',
        name: wf.validator?.name || null,
        email: cleanEmail(wf.validator),
        certainty: wf.validator?.certainty || 'incertain',
        sourceText: wf.validator?.sourceText || null,
      },
      steps,
      orderCertainty: wf.orderCertainty || 'deduit',
      orderNote: wf.orderNote || 'Ordre proposé par l’IA d’après la mise en page ; à confirmer.',
    },
    uncertainties: [
      ...(Array.isArray(f.uncertainties) ? f.uncertainties.map(String) : []),
      ...issues,
    ],
  };
}

// ---------- Point d'entrée ----------
export async function analyze({ text, html, filename, L = fr => fr }) {
  const cfg = getLlmConfig();
  const refCodes = detectCodes(text).filter(c => referenceFile(c));
  const reference = () => {
    if (!refCodes.length)
      throw new Error(
        L(
          'Aucun formulaire de référence reconnu. Choisissez un modèle d’IA dans Paramètres pour analyser ce document.',
          'No reference form recognised. Choose an AI model in Settings to analyse this document.',
        ),
      );
    return { mode: 'reference', model: null, forms: refCodes.map(loadReference) };
  };
  if (cfg.provider === 'reference') return reference();
  if (
    PROVIDERS[cfg.provider]?.needsKey &&
    !cfg.apiKey &&
    !(cfg.provider === 'anthropic' && process.env.ANTHROPIC_AUTH_TOKEN)
  ) {
    if (cfg.fallback && refCodes.length)
      return {
        ...reference(),
        warning: L(
          'Pas de clé API : propositions de référence utilisées.',
          'No API key: reference proposals used.',
        ),
      };
    throw new Error(
      L(
        'Clé API manquante : renseignez-la dans Paramètres.',
        'Missing API key: enter it in Settings.',
      ),
    );
  }
  try {
    const raw = await callModel(cfg, html, filename, L);
    const json = parseJson(raw);
    const forms = (Array.isArray(json.forms) ? json.forms : [json]).map((f, i) =>
      normalizeForm(f, text, filename, i),
    );
    const at = new Date().toISOString();
    return {
      mode: 'llm',
      model: `${cfg.provider} / ${cfg.model}`,
      forms: forms.map(f => ({ ...f, analysis: { provider: cfg.provider, model: cfg.model, at } })),
    };
  } catch (e) {
    if (cfg.fallback && refCodes.length)
      return {
        ...reference(),
        warning: L(
          `Analyse IA impossible (${e.message}) : propositions de référence utilisées.`,
          `AI analysis failed (${e.message}): reference proposals used.`,
        ),
      };
    throw new Error(L(`Analyse IA impossible : ${e.message}`, `AI analysis failed: ${e.message}`));
  }
}

// Test de connexion depuis Paramètres : petite requête, pas de données RH.
export async function testConnection(cfg, L = fr => fr) {
  if (cfg.provider === 'reference')
    return L('Mode hors ligne : aucun appel.', 'Offline mode: no call made.');
  const html = '<p>Rh99 – Test</p><table><tr><td>Nom :</td><td></td></tr></table>';
  const raw = await callModel(cfg, html, 'test.docx', L);
  const f = normalizeForm(parseJson(raw).forms?.[0] || {}, 'Rh99 – Test Nom :', 'test.docx', 0);
  const n = f.sections.flatMap(s => s.fields).length;
  return L(
    `OK : ${n} champ(s) proposé(s) par ${cfg.model}.`,
    `OK: ${n} field(s) proposed by ${cfg.model}.`,
  );
}
