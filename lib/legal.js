import { getLlmConfig, modelReady, callRaw, parseJson } from './llm';

// Ancrage des formulaires dans les sources officielles françaises.
// L'IA indique la base légale (articles du Code du travail, RGPD…), les mentions obligatoires et
// les champs attendus ; elle ne cite une URL que sur un domaine officiel, et l'URL est vérifiée
// (une seule requête GET par lien, sans robot ni aspiration). Un lien non vérifiable est remplacé
// par une recherche sur le Code du travail numérique (moteur public, intégration autorisée).

export const OFFICIAL_DOMAINS = [
  'service-public.fr',
  'entreprendre.service-public.fr',
  'legifrance.gouv.fr',
  'code.travail.gouv.fr',
  'travail-emploi.gouv.fr',
  'urssaf.fr',
  'cnil.fr',
  'moncompteformation.gouv.fr',
  'francecompetences.fr',
  'ameli.fr',
];
const officialHost = u => {
  try {
    const h = new URL(u).hostname.replace(/^www\./, '');
    return new URL(u).protocol === 'https:' &&
      OFFICIAL_DOMAINS.some(d => h === d || h.endsWith(`.${d}`))
      ? h
      : null;
  } catch {
    return null;
  }
};
export const searchUrl = q => `https://code.travail.gouv.fr/recherche?q=${encodeURIComponent(q)}`;

export const LEGAL_RULES = `Conformité (droit français) — ajoute à chaque formulaire un objet "legal" :
{"basis": [{"label": "intitulé court", "ref": "référence exacte, ex. Code du travail, art. L3142-1 ; RGPD, art. 13", "source": "Légifrance | Service-Public.fr | Code du travail numérique | URSSAF | CNIL", "url": "https://… ou null"}],
 "mentions": ["texte d'une mention à faire figurer sur le formulaire (ex. information RGPD : finalité, base légale, durée de conservation, droits, contact)"],
 "keywords": ["synonymes et termes de recherche du formulaire (5 à 12)"],
 "notes": "points d'attention pour la RH (délais, pièces justificatives, convention collective à vérifier)"}
Règles : cite uniquement des textes dont tu es sûr (sinon le nom de la démarche sur Service-Public.fr, sans numéro d'article). "url" seulement si tu connais l'adresse exacte sur service-public.fr, legifrance.gouv.fr, code.travail.gouv.fr, travail-emploi.gouv.fr, urssaf.fr ou cnil.fr ; sinon null — n'invente jamais d'URL.
Les champs que la réglementation ou l'usage rendent nécessaires (identité, dates, motif, pièces justificatives, date et signature…) doivent figurer dans "sections", avec "certainty": "deduit" et "sourceText" = la référence légale.`;

export function normalizeLegal(x) {
  if (!x || typeof x !== 'object') return null;
  const basis = (Array.isArray(x.basis) ? x.basis : [])
    .slice(0, 12)
    .map(b => {
      const url = b?.url && officialHost(String(b.url)) ? String(b.url) : null;
      const label = String(b?.label || b?.ref || '').slice(0, 200);
      return {
        label,
        ref: String(b?.ref || '').slice(0, 200),
        source: String(b?.source || '').slice(0, 60),
        url,
        search: searchUrl(b?.ref || label),
      };
    })
    .filter(b => b.label || b.ref);
  const strs = (a, n, m) =>
    (Array.isArray(a) ? a : [])
      .map(s => String(s).trim().slice(0, m))
      .filter(Boolean)
      .slice(0, n);
  return {
    basis,
    mentions: strs(x.mentions, 8, 1200),
    keywords: strs(x.keywords, 15, 60),
    notes: String(x.notes || '').slice(0, 1500),
  };
}

// Vérifie que chaque URL officielle existe (GET, 6 s, 5 liens max). Hors réseau : lien gardé, marqué non vérifié.
export async function verifyLinks(legal) {
  if (!legal) return legal;
  const at = new Date().toISOString();
  await Promise.all(
    legal.basis
      .filter(b => b.url)
      .slice(0, 5)
      .map(async b => {
        try {
          const res = await fetch(b.url, {
            redirect: 'follow',
            signal: AbortSignal.timeout(6000),
            headers: { 'User-Agent': 'StelogyHR/0.1 (verification de lien)' },
          });
          if (res.ok) {
            b.verified = true;
            const html = await res.text();
            const m = html.match(/<title[^>]*>([^<]{1,200})/i);
            if (m) b.pageTitle = m[1].trim();
          } else if (res.status === 404 || res.status === 410) {
            b.url = null;
            b.removed = 'introuvable';
          } else b.verified = false;
        } catch {
          b.verified = false;
        }
      }),
  );
  return { ...legal, checkedAt: at };
}

// Sépare le bloc « legal » d'un formulaire proposé par l'IA et vérifie ses liens.
export async function attachLegal(form) {
  const legal = normalizeLegal(form.legal);
  const { legal: _drop, ...rest } = form;
  if (!legal) return rest;
  const checked = await verifyLinks(legal);
  return { ...rest, legal: checked, keywords: checked.keywords };
}

// Revue d'un modèle existant (ex. RH8) : base légale, mentions, champs manquants.
const REVIEW_SYSTEM = `Tu es juriste RH (droit du travail français). On te donne la définition JSON d'un formulaire RH interne.
Indique sur quels textes officiels il s'appuie, les mentions qu'il doit porter et les champs qui manquent pour qu'il soit conforme et complet, comme l'attendrait un service RH français.
${LEGAL_RULES}
Ajoute à l'objet : "missingFields": [{"label", "type" (text|textarea|date|number|money|choice|yesno|checkbox|file), "why": "référence ou raison"}].
Réponds UNIQUEMENT par l'objet JSON {"basis", "mentions", "keywords", "notes", "missingFields"}.`;

export async function reviewTemplate(def, L = fr => fr) {
  const cfg = getLlmConfig();
  if (!modelReady(cfg))
    throw new Error(
      L(
        'Aucun modèle d’IA configuré (Paramètres → clé API).',
        'No AI model configured (Settings → API key).',
      ),
    );
  const compact = {
    code: def.code,
    title: def.title,
    sections: def.sections.map(s => ({
      title: s.title,
      fields: s.fields.map(f => ({
        label: f.label,
        type: f.type,
        ...(f.options ? { options: f.options } : {}),
      })),
    })),
    signataires: def.workflow?.steps?.map(s => s.role),
  };
  const raw = await callRaw(cfg, REVIEW_SYSTEM, JSON.stringify(compact), L);
  const j = parseJson(raw);
  const legal = await verifyLinks(normalizeLegal(j));
  const missing = (Array.isArray(j.missingFields) ? j.missingFields : [])
    .slice(0, 15)
    .map(m => ({
      label: String(m.label || '').slice(0, 150),
      type: String(m.type || 'text'),
      why: String(m.why || '').slice(0, 300),
    }))
    .filter(m => m.label);
  return { legal: { ...legal, model: `${cfg.provider} / ${cfg.model}` }, missingFields: missing };
}
