// Recherche floue dans la bibliothèque de modèles, sans IA (fonctionne hors ligne).
// Principe : texte normalisé (accents, casse, ligatures), découpage en mots, chaque mot en trigrammes
// (« conge » → « __c », « _co », « con », « ong », « nge », « ge_ »). Deux mots sont proches si leurs
// trigrammes se recouvrent (coefficient de Dice) : les fautes de frappe (« formaton », « télétravial »)
// gardent la plupart de leurs trigrammes. Les mots rares de la bibliothèque pèsent plus (IDF),
// et un petit dictionnaire de synonymes RH élargit la requête (« congé » ↔ « absence »…).

export const norm = s =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .replace(/[’']/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const STOP = new Set(
  'a au aux avec ce ces d dans de des du en est et il je l la le les leur lui ma mais me mes mon ne nous on ou par pas pour qu que qui sa se ses son sur ta te tes ton tu un une vos votre vous y ex etc'.split(
    ' ',
  ),
);

export const tokens = s =>
  norm(s)
    .split(' ')
    .filter(w => w && !STOP.has(w));

// Synonymes / notions voisines (sens large, à enrichir). Les clés et valeurs sont normalisées.
// Mots de titre trop génériques pour distinguer deux modèles.
const GENERIC = new Set([
  'formulaire',
  'demande',
  'interne',
  'fiche',
  'document',
  'compte',
  'rendu',
  'modele',
]);

const SYN = [
  ['conge', 'absence', 'vacances', 'repos', 'rtt'],
  ['salaire', 'remuneration', 'paie', 'avance', 'acompte', 'prime'],
  ['formation', 'stage', 'cpf', 'apprentissage', 'certification'],
  ['recrutement', 'embauche', 'poste', 'candidat', 'entretien', 'cdi', 'cdd'],
  ['modification', 'changement', 'mutation', 'promotion', 'avenant', 'situation'],
  ['depart', 'demission', 'sortie', 'licenciement', 'rupture', 'fin'],
  ['teletravail', 'distance', 'domicile', 'remote'],
  ['attestation', 'certificat', 'justificatif', 'releve'],
  ['evaluation', 'bilan', 'appreciation', 'avis'],
  ['frais', 'note', 'remboursement', 'deplacement', 'mission'],
  ['maladie', 'arret', 'medical', 'accident'],
  ['naissance', 'paternite', 'maternite', 'parental', 'adoption'],
];
const SYN_MAP = new Map();
for (const g of SYN)
  for (const w of g)
    SYN_MAP.set(
      w,
      g.filter(x => x !== w),
    );

const gramCache = new Map();
export function trigrams(w) {
  let g = gramCache.get(w);
  if (g) return g;
  const p = `__${w}_`;
  g = new Set();
  for (let i = 0; i < p.length - 2; i++) g.add(p.slice(i, i + 3));
  if (gramCache.size > 20000) gramCache.clear();
  gramCache.set(w, g);
  return g;
}

// Similarité de deux mots dans [0, 1].
export function wordSim(a, b) {
  if (a === b) return 1;
  // Codes (« rh8 », « rh10 ») : pas d'à-peu-près, sinon RH8 ressemblerait à RH1.
  if (/\d/.test(a) || /\d/.test(b)) return 0;
  // Début de mot (saisie en cours) : « forma » → « formation ».
  if (a.length >= 3 && b.startsWith(a)) return 0.95;
  if (b.length >= 4 && a.startsWith(b)) return 0.85;
  const A = trigrams(a),
    B = trigrams(b);
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  return (2 * inter) / (A.size + B.size);
}

const MIN_SIM = 0.5;

// Texte indexé d'un modèle, par zone (poids).
export function templateZones(t) {
  const def = t.def || {};
  const fields = (def.sections || []).flatMap(s => [
    s.title,
    ...(s.fields || []).map(f => f.label),
  ]);
  return [
    { w: 3, text: `${t.code || def.code || ''}` },
    { w: 3, text: def.title || '' },
    { w: 2, text: (def.keywords || []).join(' ') },
    {
      w: 1.5,
      text: (def.legal?.basis || []).map(b => `${b.label || ''} ${b.ref || ''}`).join(' '),
    },
    { w: 1, text: fields.join(' ') },
  ];
}

// Index : pour chaque modèle, ses mots avec le poids de la meilleure zone ; IDF calculée sur la bibliothèque.
export function buildIndex(items) {
  const docs = items.map(t => {
    const words = new Map();
    for (const z of templateZones(t))
      for (const w of tokens(z.text)) words.set(w, Math.max(words.get(w) || 0, z.w));
    return { t, words, title: tokens(t.def?.title || '') };
  });
  const df = new Map();
  for (const d of docs) for (const w of d.words.keys()) df.set(w, (df.get(w) || 0) + 1);
  const N = Math.max(docs.length, 1);
  const idf = w => Math.log(1 + N / (1 + (df.get(w) || 0)));
  return { docs, idf, N };
}

function bestMatch(q, words) {
  let best = 0,
    zone = 0;
  for (const [w, z] of words) {
    const s = wordSim(q, w);
    if (s >= MIN_SIM && s * z > best * zone) {
      best = s;
      zone = z;
    }
  }
  return { sim: best, zone };
}

// Score d'un modèle pour une requête, dans [0, 1].
// - couverture : part (pondérée) des mots de la requête retrouvés dans le modèle (synonymes à 70 %) ;
// - titre : part des mots du titre retrouvés dans la requête — utile pour une longue description
//   (« demande de télétravail pour… ») face à un titre court (« Demande de télétravail »).
export function scoreDoc(qTokens, d, idf) {
  if (!qTokens.length) return { score: 0, coverage: 0, titleCov: 0, matched: [] };
  let num = 0,
    den = 0;
  const matched = [];
  for (const q of qTokens) {
    const wq = /^\d+$/.test(q) ? 0.5 : idf(q);
    den += wq;
    let { sim, zone } = bestMatch(q, d.words);
    let via = null;
    for (const s of SYN_MAP.get(q) || []) {
      const m = bestMatch(s, d.words);
      if (m.sim * 0.7 > sim) {
        sim = m.sim * 0.7;
        zone = m.zone;
        via = s;
      }
    }
    if (sim > 0) {
      num += wq * sim * Math.min(1, 0.6 + zone / 5);
      matched.push(via ? `${q}→${via}` : q);
    }
  }
  const coverage = den ? num / den : 0;
  let tNum = 0,
    tDen = 0;
  const qSet = new Map(qTokens.map(q => [q, 1]));
  for (const w of d.title) {
    const wt = idf(w) * (GENERIC.has(w) ? 0.2 : 1);
    tDen += wt;
    let sim = bestMatch(w, qSet).sim;
    for (const s of SYN_MAP.get(w) || []) sim = Math.max(sim, bestMatch(s, qSet).sim * 0.7);
    tNum += wt * sim;
  }
  const titleCov = tDen ? tNum / tDen : 0;
  // Requête courte : la couverture compte ; longue description : le titre compte davantage.
  const long = qTokens.length > 6;
  const score = long
    ? Math.max(titleCov * 0.9, coverage * 1.2)
    : Math.max(coverage, titleCov * 0.8);
  return { score: Math.min(1, score), coverage, titleCov, matched };
}

// Recherche : renvoie [{ t, score, matched }] trié, au-dessus du seuil.
export function fuzzySearch(items, query, { min = 0.35, limit = 50 } = {}) {
  const q = [...new Set(tokens(query))].slice(0, 40);
  if (!q.length) return [];
  const { docs, idf } = buildIndex(items);
  return docs
    .map(d => ({ t: d.t, ...scoreDoc(q, d, idf) }))
    .filter(r => r.score >= min)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

// Doublons probables avant de créer un modèle : le titre existant doit se retrouver dans la description.
export function duplicateCandidates(items, text, { min = 0.55, limit = 5 } = {}) {
  const q = [...new Set(tokens(text))].slice(0, 60);
  if (!q.length) return [];
  const { docs, idf } = buildIndex(items);
  return docs
    .map(d => {
      const r = scoreDoc(q, d, idf);
      return {
        t: d.t,
        ...r,
        score: Math.min(1, 0.65 * r.titleCov + 0.35 * Math.min(1, r.coverage * 1.5)),
      };
    })
    .filter(r => r.score >= min)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
