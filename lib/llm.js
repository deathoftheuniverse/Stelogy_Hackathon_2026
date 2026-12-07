import fs from 'node:fs';
import path from 'node:path';
import Anthropic from '@anthropic-ai/sdk';

const FORMS_DIR = path.join(process.cwd(), 'data', 'forms');
export const loadReference = (code) => JSON.parse(fs.readFileSync(path.join(FORMS_DIR, `${code}.json`), 'utf8'));

// Repère les formulaires présents dans le texte (« Rh9 – … », « Rh10 – … »).
export function detectCodes(text) {
  const found = [];
  for (const m of text.matchAll(/\bRh\s?(\d{1,2})\s*[-–]/gi)) {
    const code = `RH${m[1]}`;
    if (!found.includes(code)) found.push(code);
  }
  return found;
}

const SYSTEM = `Tu analyses des formulaires RH Word (texte/HTML extrait) et tu proposes leur version web en JSON.
Règles : un document peut contenir plusieurs formulaires — propose-les séparément, sans les fusionner.
Pour chaque champ : required = "obligatoire" | "facultatif" | "indetermine", certainty = "explicite" | "deduit" | "incertain", sourceText = passage source.
Types : text, textarea, date, number, money, choice (avec options et multiple true/false), yesno, checkbox, table (rows, columns), rating (rows, scale, withRemarks), file.
Conditions : showIf { field, in: [...] } sur un champ ou une section.
Circuit : workflow.validator et workflow.steps (order, role, name, email, kind "signature" | "validation_signature", certainty, sourceText, decisionFields optionnels).
N'invente jamais d'adresse e-mail : email = null si absente du document. Un nom n'est pas une adresse.
Liste les points à confirmer dans "uncertainties".
Réponds uniquement par un objet JSON {"forms": [ ... ]} sans texte autour.`;

export async function analyzeWithClaude(html, filename) {
  const client = new Anthropic();
  const example = fs.readFileSync(path.join(FORMS_DIR, 'RH1.json'), 'utf8');
  const stream = client.beta.messages.stream({
    model: 'claude-opus-5-5',
    max_tokens: 64000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'medium' },
    system: SYSTEM + '\n\nExemple de format attendu (un formulaire) :\n' + example,
    messages: [{ role: 'user', content: `Fichier : ${filename}\n\n${html}` }],
  });
  const msg = await stream.finalMessage();
  if (msg.stop_reason === 'refusal') throw new Error('Analyse refusée par le modèle.');
  const text = msg.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
  const json = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
  return json.forms;
}

// Analyse : Claude si une clé est configurée, sinon les propositions de référence pré-générées.
export async function analyze({ text, html, filename }) {
  if (process.env.ANTHROPIC_API_KEY) {
    return { mode: 'llm', forms: await analyzeWithClaude(html, filename) };
  }
  const codes = detectCodes(text).filter((c) => fs.existsSync(path.join(FORMS_DIR, `${c}.json`)));
  if (!codes.length) throw new Error('Aucun formulaire reconnu. Configurez ANTHROPIC_API_KEY pour analyser de nouveaux documents.');
  return { mode: 'reference', forms: codes.map(loadReference) };
}
