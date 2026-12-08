import { getLlmConfig, modelReady, callRaw, parseJson } from './llm';
import { fuzzySearch, duplicateCandidates } from './search';

// Couche « par le sens » au-dessus de la recherche floue : l'IA reçoit un catalogue compact
// (code, titre, quelques libellés) et dit quels modèles répondent au besoin, même sans mot commun
// (« changement de poste » → RH8 « modification de situation »). Sans IA configurée, ou si l'appel
// échoue / dépasse le délai, on garde la recherche floue seule.

const SYSTEM = `Tu aides à retrouver des formulaires RH dans une bibliothèque.
On te donne une requête (ou la description d'un formulaire à créer) et un catalogue de modèles existants.
Indique les modèles qui répondent au même besoin (même démarche RH), pas ceux qui partagent seulement des mots.
"score" : 1 = c'est le même formulaire ; 0.7 = très proche, réutilisable ou à compléter ; 0.4 = lié.
"reason" : une phrase courte en français.
Réponds UNIQUEMENT par {"matches": [{"id": <id>, "score": <0..1>, "reason": "..."}]} (liste vide si rien ne correspond).`;

const cache = new Map();
const TIMEOUT = 30_000;

function catalog(items) {
  return items.map(t => {
    const labels = (t.def.sections || [])
      .flatMap(s => (s.fields || []).map(f => f.label))
      .slice(0, 18);
    return {
      id: t.id,
      code: t.code,
      title: t.def.title,
      keywords: t.def.keywords || undefined,
      champs: labels.join(' ; '),
    };
  });
}

export async function aiMatches(query, items, L = fr => fr) {
  const cfg = getLlmConfig();
  if (!modelReady(cfg) || !items.length) return { matches: [], used: false };
  const cat = catalog(items);
  const key = `${cfg.provider}|${cfg.model}|${query}|${cat.map(c => c.id).join(',')}`;
  if (cache.has(key)) return cache.get(key);
  const user = `Requête :\n${String(query).slice(0, 4000)}\n\nCatalogue :\n${JSON.stringify(cat)}`;
  try {
    const raw = await Promise.race([
      callRaw(cfg, SYSTEM, user, L),
      new Promise((_, rej) =>
        setTimeout(() => rej(new Error(L('délai dépassé', 'timed out'))), TIMEOUT),
      ),
    ]);
    const ids = new Set(items.map(t => t.id));
    const matches = (parseJson(raw).matches || [])
      .map(m => ({
        id: Number(m.id),
        score: Math.max(0, Math.min(1, Number(m.score) || 0)),
        reason: String(m.reason || ''),
      }))
      .filter(m => ids.has(m.id) && m.score >= 0.4);
    const out = { matches, used: true, model: `${cfg.provider} / ${cfg.model}` };
    if (cache.size > 200) cache.clear();
    cache.set(key, out);
    return out;
  } catch (e) {
    return { matches: [], used: false, error: e.message };
  }
}

// Une ligne par code (dernière version non archivée) : on compare des formulaires, pas des versions.
export function latestPerCode(templates) {
  const by = new Map();
  for (const t of templates) {
    if (t.status === 'archived') continue;
    const cur = by.get(t.code);
    if (!cur || t.version > cur.version) by.set(t.code, t);
  }
  return [...by.values()];
}

// Fusion : score = max(flou, IA) ; on garde la raison donnée par l'IA.
function merge(fuzzy, ai, items) {
  const out = new Map();
  for (const r of fuzzy)
    out.set(r.t.id, { t: r.t, score: r.score, fuzzy: r.score, matched: r.matched });
  for (const m of ai) {
    const cur = out.get(m.id) || { t: items.find(x => x.id === m.id), score: 0, fuzzy: 0 };
    out.set(m.id, { ...cur, score: Math.max(cur.score, m.score), ai: m.score, reason: m.reason });
  }
  return [...out.values()].sort((a, b) => b.score - a.score);
}

// Recherche dans la bibliothèque (page Modèles).
export async function searchTemplates(templates, query, { ai = false, L } = {}) {
  const items = latestPerCode(templates);
  const fuzzy = fuzzySearch(items, query);
  if (!ai) return { results: merge(fuzzy, [], items), ai: { used: false } };
  const r = await aiMatches(query, items, L);
  return { results: merge(fuzzy, r.matches, items), ai: r };
}

// Modèles proches avant d'en générer un nouveau (éviter les doublons).
export async function similarBeforeCreate(templates, description, { L } = {}) {
  const items = latestPerCode(templates);
  const fuzzy = duplicateCandidates(items, description);
  const r = await aiMatches(description, items, L);
  return {
    results: merge(
      fuzzy,
      r.matches.filter(m => m.score >= 0.6),
      items,
    )
      .filter(x => x.score >= 0.55)
      .slice(0, 5),
    ai: r,
  };
}
