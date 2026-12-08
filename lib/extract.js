import { validDate } from './formlogic';
// Reprise des valeurs d'un formulaire Word déjà rempli dans les champs d'un modèle publié.
// Extraction locale et déterministe (aucune donnée personnelle n'est envoyée à un modèle d'IA) :
// on s'appuie sur la structure du document (tableaux, cellules, lignes) et sur les libellés du modèle.
// Chaque valeur reprise est marquée « ok », « à vérifier » ou « non trouvée » pour relecture.

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = s =>
  s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) =>
    e[0] === '#'
      ? String.fromCodePoint(
          e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1)),
        )
      : (ENT[e] ?? m),
  );
export const norm = s =>
  String(s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[☐☒]/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

// ---------- HTML (mammoth) → lignes, cellules, rangées ----------
export function parseDoc(html) {
  const rows = []; // { table, cells: [{ lines: [] }] }
  const stack = []; // tables ouvertes
  let tableCount = 0,
    row = null,
    cell = null,
    buf = '';
  const flush = () => {
    const t = buf.replace(/\s+/g, ' ').trim();
    buf = '';
    if (!t) return;
    if (cell) cell.lines.push(t);
    else rows.push({ table: -1, cells: [{ lines: [t] }] });
  };
  const re = /<(\/?)(table|tr|td|th|p|br|li|h\d|input|img)\b([^>]*)>|<[^>]+>|([^<]+)/gi;
  for (const m of html.matchAll(re)) {
    if (m[4] != null) {
      buf += decode(m[4]);
      continue;
    }
    const [, close, tag0, attrs] = m;
    if (!tag0) continue;
    const tag = tag0.toLowerCase();
    if (tag === 'table') {
      flush();
      if (!close) (stack.push({ id: tableCount++, row, cell }), (row = null), (cell = null));
      else {
        const s = stack.pop();
        row = s?.row ?? null;
        cell = s?.cell ?? null;
      }
    } else if (tag === 'tr') {
      if (!close) {
        row = { table: stack.at(-1)?.id ?? -1, cells: [] };
        rows.push(row);
      } else {
        flush();
        row = null;
      }
    } else if (tag === 'td' || tag === 'th') {
      if (!close) {
        cell = { lines: [] };
        row?.cells.push(cell);
      } else {
        flush();
        cell = null;
      }
    } else if (tag === 'input') {
      buf += /checked/i.test(attrs) ? ' ☒ ' : ' ☐ ';
    } else if (tag === 'img') {
      // images ignorées (pictogrammes de notation)
    } else if (close || tag === 'br') flush();
  }
  flush();
  // Index à plat des lignes
  const lines = [];
  rows.forEach((r, ri) =>
    r.cells.forEach((c, ci) =>
      c.lines.forEach((t, k) => lines.push({ ri, ci, k, text: t, n: norm(t) })),
    ),
  );
  return { rows, lines };
}

// ---------- Libellés ----------
function keysFor(f) {
  const out = new Set([norm(f.label)]);
  for (const part of String(f.sourceText || '').split(/\s+[—|]\s+/)) {
    const p = part.split('☐')[0];
    out.add(norm(p.split(':')[0]));
    out.add(norm(p));
    if (p.includes(':')) out.add(norm(p.split(':').slice(1).join(':')));
  }
  return [...out].filter(k => k.length >= 3);
}

// La ligne est-elle le libellé (éventuellement suivi d'une valeur « Libellé : valeur ») ?
function labelMatch(line, keys) {
  const raw = line.text;
  const n = line.n;
  for (const k of keys) {
    if (n === k) return { inline: '' };
    if (raw.includes(':')) {
      const [before, ...after] = raw.split(':');
      if (norm(before) === k) return { inline: after.join(':').trim() };
    }
    if (n.startsWith(k) && n.length - k.length <= 2) return { inline: '' }; // pluriel, ponctuation
    if (k.startsWith(n) && n.length >= 8 && k.length - n.length <= 3) return { inline: '' };
  }
  return null;
}

const EMPTY_RE = /^(sans objet|non applicable|n\/?a|neant|néant)(\b|$)|^[-–—]+$/i;
const isEmptyMarker = s => EMPTY_RE.test(String(s).trim());

// ---------- Conversions ----------
function toDate(s) {
  const result = parseDate(s);
  return validDate(result.v) ? result : { v: null, note: `date non reconnue : « ${s} »` };
}

function parseDate(s) {
  const isoM = /(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (isoM) return { v: isoM[0] };
  const r2 = /(\d{1,2})[/.](\d{1,2})\s*[–-]\s*(\d{1,2})[/.](\d{1,2})[/.](\d{4})/.exec(s);
  if (r2) return { v: iso(r2[1], r2[2], r2[5]), note: `période ${r2[0]} : date de début retenue` };
  const r = /(\d{1,2})\s*[–-]\s*(\d{1,2})[/.](\d{1,2})[/.](\d{2,4})/.exec(s);
  if (r)
    return {
      v: iso(r[1], r[3], r[4]),
      note: `période ${r[1]}–${r[2]}/${r[3]}/${r[4]} : date de début retenue`,
    };
  const m = /(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/.exec(s);
  if (m)
    return {
      v: iso(m[1], m[2], m[3]),
      note: s.trim().length > m[0].length + 2 ? `texte d’origine : « ${s.trim()} »` : null,
    };
  return { v: null, note: `date non reconnue : « ${s} »` };
}
const iso = (d, m, y) =>
  `${y.length === 2 ? '20' + y : y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
function toNumber(s) {
  const m = /[+−-]?\s*\d[\d\s  .,]*/.exec(s);
  if (!m) return { v: null, note: `montant non reconnu : « ${s} »` };
  let x = m[0].replace('−', '-').replace(/[\s  ]/g, '');
  if (/,\d{1,2}$/.test(x)) x = x.replace(/\./g, '').replace(',', '.');
  else x = x.replace(/[.,](?=\d{3}\b)/g, '').replace(',', '.');
  x = x.replace(/[.,]$/, '');
  let suffix = s.slice(m.index + m[0].length);
  const thousands = /^k\s*(?:€|eur(?:os)?\b)/i.exec(suffix);
  if (thousands) {
    x = String(Number((Number(x) * 1000).toFixed(6)));
    suffix = suffix.slice(thousands[0].length);
  }
  const rest = (s.slice(0, m.index) + suffix).replace(/[€h\s]|eur(os)?|heures?/gi, '');
  return { v: x, note: rest.length > 0 ? `texte d’origine : « ${s.trim()} »` : null };
}
// Cases à cocher : « ☒ CDI ☐ CDD – 6 mois » → [{checked, text}]
function boxes(s) {
  return [...String(s).matchAll(/([☐☒])\s*([^☐☒]*)/g)].map(m => ({
    checked: m[1] === '☒',
    text: m[2].trim(),
  }));
}
function matchOption(text, options) {
  const n = norm(text);
  let best = null;
  for (const o of options) {
    const k = norm(o);
    if (n === k || n.startsWith(k + ' ')) if (!best || k.length > norm(best).length) best = o;
  }
  return best;
}
const extraAfter = (text, option) => {
  const t = text.trim();
  const i = norm(t).startsWith(norm(option)) ? option.length : 0;
  return t
    .slice(i)
    .replace(/^[\s:–—-]+/, '')
    .trim();
};

// ---------- Extraction pour un modèle ----------
export function extractForTemplate(def, html, users = []) {
  const doc = parseDoc(html);
  const { rows } = doc;
  // Partie du document qui concerne ce modèle (un même Word peut contenir RH9 et RH10).
  let lines = doc.lines;
  const heads = lines
    .map((l, i) => ({ i, m: /^rh\s?(\d{1,2})\s*[-–]/i.exec(l.text) }))
    .filter(h => h.m);
  const mine = heads.findIndex(h => `RH${h.m[1]}` === String(def.code).toUpperCase());
  if (mine >= 0) lines = lines.slice(heads[mine].i, heads[mine + 1]?.i ?? lines.length);

  const fields = def.sections.flatMap(s => s.fields);
  const keyMap = new Map(fields.map(f => [f.id, keysFor(f)]));
  const isAnyLabel = (line, exceptId) =>
    fields.some(f => f.id !== exceptId && f.type !== 'file' && labelMatch(line, keyMap.get(f.id)));
  const cellOf = l => rows[l.ri]?.cells[l.ci];
  const used = new Set();
  const data = {};
  const report = [];
  let cursor = 0;

  // Le libellé du modèle d'abord, puis les variantes tirées du texte source.
  const findLabel = f => {
    const scan = (keys, from, to) => {
      for (let i = from; i < to; i++) {
        if (used.has(i)) continue;
        const m = labelMatch(lines[i], keys);
        if (m) return { i, ...m };
      }
      return null;
    };
    const primary = [norm(f.label)],
      all = keyMap.get(f.id);
    return (
      scan(primary, cursor, lines.length) ||
      scan(all, cursor, lines.length) ||
      scan(primary, 0, cursor) ||
      scan(all, 0, cursor)
    );
  };
  // Champ désigné par une ligne (libellé exact prioritaire).
  const fieldOfLine = t => {
    const line = { text: t, n: norm(t) };
    const g =
      fields.find(x => x.type !== 'file' && labelMatch(line, [norm(x.label)])) ||
      fields.find(x => x.type !== 'file' && labelMatch(line, keyMap.get(x.id)));
    return g ? { id: g.id, exact: !!labelMatch(line, [norm(g.label)]) } : null;
  };

  // Valeur associée à un libellé trouvé à la ligne i.
  const valueAt = (f, hit) => {
    const l = lines[hit.i];
    if (hit.inline && !/^[☐☒\s]*$/.test(hit.inline)) return { text: hit.inline };
    const cell = cellOf(l);
    const row = rows[l.ri];
    const next = row.cells[l.ci + 1];
    // Plusieurs libellés dans la même cellule → correspondance ligne à ligne avec la cellule voisine.
    const tagged = cell.lines.map((t, k) => ({ t, k, f: fieldOfLine(t) })).filter(x => x.f);
    // Une même rubrique repérée deux fois dans la cellule (titre + libellé) : on garde le libellé exact.
    const labelIdx = tagged.filter(
      x => !tagged.some(y => y !== x && y.f.id === x.f.id && y.f.exact && !x.f.exact),
    );
    if (labelIdx.length > 1 && next?.lines.length) {
      let j = labelIdx.findIndex(x => x.k === l.k);
      if (j < 0) j = labelIdx.findIndex(x => x.f.id === f.id);
      if (next.lines.length === labelIdx.length) return { text: next.lines[j] };
      if (next.lines.length === 1) {
        const parts = next.lines[0].split(/\s*;\s*/).filter(Boolean);
        if (parts.length === labelIdx.length)
          return { text: parts[j], note: 'valeur découpée au « ; »' };
        if (isEmptyMarker(next.lines[0])) return { text: next.lines[0] };
        if (j === 0)
          return {
            text: next.lines[0],
            check: true,
            note: `une seule réponse pour ${labelIdx.length} rubriques : à répartir`,
          };
        return { text: '', check: true, note: 'réponse groupée sous la première rubrique' };
      }
    }
    if (
      next &&
      next.lines.length &&
      !isAnyLabel({ text: next.lines[0], n: norm(next.lines[0]) }, f.id)
    )
      return { text: next.lines.join('\n') };
    // Valeur sur les lignes suivantes de la même cellule (« Nom du demandeur : » / « Nicolas Perrin »).
    const after = cell.lines.slice(l.k + 1);
    const stop = after.findIndex(t => isAnyLabel({ text: t, n: norm(t) }, f.id));
    const below = stop < 0 ? after : after.slice(0, stop);
    if (below.length) return { text: below.join('\n') };
    // Cases à cocher sur la rangée suivante (« Nature de la demande : » puis « ☒ … »).
    if (['choice', 'yesno'].includes(f.type)) {
      const nr = rows[l.ri + 1];
      const t = nr?.cells.flatMap(c => c.lines).join(' ');
      if (t && /[☐☒]/.test(t)) return { text: t };
    }
    return { text: '' };
  };

  const set = (f, v, status, note) => {
    if (v != null && v !== '' && !(Array.isArray(v) && !v.length)) data[f.id] = v;
    report.push({ id: f.id, label: f.label, status, note: note || null });
  };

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
    if (data[f.id] != null) {
      report.find(r => r.id === f.id) ||
        report.push({
          id: f.id,
          label: f.label,
          status: 'check',
          note: 'déduit d’une case cochée',
        });
      continue;
    }
    if (f.type === 'table' || f.type === 'rating') {
      gridField(f);
      continue;
    }
    const hit = findLabel(f);
    if (!hit) {
      if (f.type === 'choice' && f.multiple) {
        multiFromBoxes(f, lines);
        continue;
      }
      set(f, null, 'missing', 'rubrique non trouvée dans le document');
      continue;
    }
    used.add(hit.i);
    cursor = hit.i + 1;
    const { text, check, note } = valueAt(f, hit);
    let t = String(text || '').trim();
    // « Durée du renouvellement : 6 mois » → « 6 mois » quand le préfixe est un libellé de la rubrique.
    const pre = /^([^:\n]{3,60}):\s*(.+)$/s.exec(t);
    if (pre && keyMap.get(f.id).includes(norm(pre[1]))) t = pre[2].trim();
    if (!t || /^[☐\s]+$/.test(t)) {
      set(f, null, 'missing', note || 'non renseigné');
      continue;
    }
    if (isEmptyMarker(t) && f.type !== 'yesno') {
      set(f, null, 'ok', `« ${t} »`);
      continue;
    }

    switch (f.type) {
      case 'date': {
        const r = toDate(t);
        set(f, r.v, r.v && !r.note && !check ? 'ok' : 'check', note || r.note);
        break;
      }
      case 'number':
      case 'money': {
        const r = toNumber(t);
        set(f, r.v, r.v && !r.note && !check ? 'ok' : 'check', note || r.note);
        break;
      }
      case 'yesno': {
        const b = boxes(t).filter(x => x.checked);
        if (b.length > 1) {
          set(f, null, 'check', 'plusieurs réponses cochées');
          break;
        }
        const src = b.length ? b[0].text : t;
        const v = /^oui\b/i.test(src) ? 'oui' : /^non\b/i.test(src) ? 'non' : null;
        set(
          f,
          v,
          v && (b.length || norm(src) === v) ? 'ok' : v ? 'check' : 'missing',
          v
            ? b.length
              ? null
              : `texte d’origine : « ${t} »`
            : isEmptyMarker(t)
              ? `« ${t} »`
              : 'aucune case cochée',
        );
        break;
      }
      case 'checkbox': {
        const b = boxes(t);
        set(f, b.length ? b.some(x => x.checked) : /^oui/i.test(t), 'ok');
        break;
      }
      case 'choice': {
        const b = boxes(t);
        if (b.length) {
          const picked = b
            .filter(x => x.checked)
            .map(x => ({ x, o: matchOption(x.text, f.options) }))
            .filter(p => p.o);
          // Précision écrite après une option (« Autre : … », « – 6 mois ») → champ suivant prévu pour cela.
          const extras = b
            .map(x => ({ o: matchOption(x.text, f.options), e: x.o ?? null, x }))
            .map(p => ({ ...p, e: p.o ? extraAfter(p.x.text, p.o) : '' }))
            .filter(p => p.e);
          for (const p of extras) {
            const target =
              fields.find(g => g.id === `${f.id}_autre`) || fields[fields.indexOf(f) + 1];
            if (target && ['text', 'textarea'].includes(target.type) && data[target.id] == null) {
              data[target.id] = p.e;
              const own = p.x.checked;
              report.push({
                id: target.id,
                label: target.label,
                status: own ? 'ok' : 'check',
                note: own ? null : `écrit après « ${p.o} » (non cochée) : à vérifier`,
              });
            }
          }
          if (f.multiple)
            set(
              f,
              picked.map(p => p.o),
              picked.length ? 'ok' : 'missing',
              picked.length ? null : 'aucune case cochée',
            );
          else
            set(
              f,
              picked[0]?.o ?? null,
              picked.length === 1 ? 'ok' : picked.length ? 'check' : 'missing',
              picked.length > 1
                ? 'plusieurs cases cochées'
                : picked.length
                  ? null
                  : 'aucune case cochée',
            );
        } else {
          const o = matchOption(t, f.options);
          set(
            f,
            o,
            o ? 'check' : 'missing',
            o ? `texte d’origine : « ${t} »` : `« ${t} » ne correspond à aucune option`,
          );
        }
        if (f.multiple && !data[f.id]?.length) {
          report.pop();
          multiFromBoxes(f, lines);
        }
        break;
      }
      default:
        set(f, t, check ? 'check' : 'ok', note);
    }
  }

  function multiFromBoxes(f, ls) {
    const picked = [];
    for (const l of ls)
      for (const b of boxes(l.text))
        if (b.checked) {
          const o = matchOption(b.text, f.options);
          if (o && !picked.includes(o)) picked.push(o);
        }
    set(f, picked, picked.length ? 'ok' : 'missing', picked.length ? null : 'aucune case cochée');
  }

  // Tableaux (lignes × colonnes) et grilles d'appréciation (lignes × échelle).
  function gridField(f) {
    const cols = f.type === 'table' ? f.columns : f.scale;
    const segRows = [...new Set(lines.map(l => l.ri))];
    let header = null;
    for (const ri of segRows) {
      const cells = rows[ri].cells.map(c => norm(c.lines.join(' ')));
      const idx = cols.map(c => cells.indexOf(norm(c)));
      if (idx.filter(x => x >= 0).length >= Math.min(cols.length, f.type === 'rating' ? 3 : 2)) {
        header = { ri, idx, cells };
        break;
      }
    }
    if (!header) {
      set(f, null, 'missing', 'tableau non trouvé');
      return;
    }
    const remarkIdx = header.cells.findIndex(c => c.startsWith('remarque'));
    const value = {};
    let missing = 0,
      odd = 0;
    for (const r of f.rows) {
      const k = norm(r);
      const ri = segRows.find(
        x =>
          x > header.ri &&
          rows[x].table === rows[header.ri].table &&
          (() => {
            const n = norm(rows[x].cells[0]?.lines.join(' '));
            return n && (n === k || n.startsWith(k) || (k.startsWith(n) && n.length >= 6));
          })(),
      );
      if (ri == null) {
        missing++;
        continue;
      }
      const cells = rows[ri].cells;
      if (f.type === 'table') {
        const vals = {};
        f.columns.forEach((c, j) => {
          const i = header.idx[j] >= 0 ? header.idx[j] : j + 1;
          const t = cells[i]?.lines.join(' ').trim();
          if (t) vals[c] = t;
        });
        if (Object.keys(vals).length) value[r] = vals;
      } else {
        const marked = f.scale.filter((s, j) =>
          /^(x|☒|✓|✔)$/i.test(cells[header.idx[j]]?.lines.join(' ').trim() || ''),
        );
        const remark = remarkIdx >= 0 ? cells[remarkIdx]?.lines.join(' ').trim() : '';
        if (marked.length > 1) odd++;
        if (marked.length || remark)
          value[r] = { ...(marked[0] ? { score: marked[0] } : {}), ...(remark ? { remark } : {}) };
        else missing++;
      }
    }
    const filled = Object.keys(value).length;
    set(
      f,
      filled ? value : null,
      filled && !missing && !odd ? 'ok' : filled ? 'check' : 'missing',
      missing ? `${missing} ligne(s) sans réponse` : odd ? 'plusieurs notes sur une ligne' : null,
    );
  }

  // Signataires nommés dans le Word (« Validation Directeur — Nom : Marc Dubois ») → annuaire.
  const signers = [];
  const assignees = {};
  def.workflow.steps.forEach((st, i) => {
    if (st.assignee === 'requester') return;
    const rk = norm(st.role);
    const cellRef = lines.find(l => {
      const n = l.n;
      return (
        (n.startsWith('validation') || n.startsWith('signature')) &&
        (n.endsWith(' ' + rk) || n.includes(' ' + rk + ' '))
      );
    });
    if (!cellRef) return;
    const cell = cellOf(cellRef);
    const name = cell.lines
      .map(t => t.trim())
      .find(t => {
        const n = norm(t);
        return (
          t !== cellRef.text &&
          !t.includes(':') &&
          !/signature|validation|budget|exemple|favorable|^date/i.test(n) &&
          /^[A-Za-zÀ-ÿ' -]{3,60}$/.test(t) &&
          t.trim().split(/\s+/).length >= 2
        );
      });
    if (!name) return;
    const nn = norm(name);
    const u = users.find(
      x =>
        norm(x.name) === nn ||
        norm(x.name).split(' ').sort().join(' ') === nn.split(' ').sort().join(' '),
    );
    signers.push({
      step: i,
      role: st.role,
      name,
      userId: u?.id ?? null,
      userName: u?.name ?? null,
      assignee: st.assignee,
      fixedUserId: st.userId ?? null,
    });
    if (st.assignee === 'choose' && u) assignees[i] = String(u.id);
  });

  const decisionFields = def.workflow.steps.flatMap(s =>
    (s.decisionFields || []).map(d => d.label),
  );
  return { data, assignees, report, signers, decisionFields };
}

// Valeur proposée par un modèle d'IA → format attendu par le champ (ou null si inexploitable).
export function coerceValue(f, v) {
  if (v == null || v === '') return null;
  const s = typeof v === 'string' ? v.trim() : v;
  switch (f.type) {
    case 'date': {
      if (typeof s !== 'string') return null;
      return toDate(s).v;
    }
    case 'number':
    case 'money':
      return toNumber(String(s)).v;
    case 'yesno': {
      const n = norm(String(s));
      return n.startsWith('oui') || n === 'true' || n === 'yes'
        ? 'oui'
        : n.startsWith('non') || n === 'false' || n === 'no'
          ? 'non'
          : null;
    }
    case 'checkbox':
      return s === true || /^(oui|true|yes)$/i.test(String(s));
    case 'choice': {
      const arr = (Array.isArray(s) ? s : [s])
        .map(x => f.options.find(o => norm(o) === norm(x)) || matchOption(String(x), f.options))
        .filter(Boolean);
      return f.multiple ? [...new Set(arr)] : (arr[0] ?? null);
    }
    case 'table':
    case 'rating':
      return typeof s === 'object' && !Array.isArray(s) ? s : null;
    case 'file':
      return null;
    default:
      return typeof s === 'string' ? s : String(s);
  }
}
