import fs from 'node:fs';
import path from 'node:path';

// Sauvegarde des modèles en fichiers JSON : data/templates/<CODE>/v<version>-<horodatage>.json.
// Chaque création / modification / publication / archivage réécrit le fichier du modèle concerné.
// Au démarrage, les fichiers absents de la base sont réimportés : on partage ainsi les modèles via git
// (chaque membre de l'équipe a sa propre base locale) et on peut reconstruire une base perdue.
export const TEMPLATES_DIR =
  process.env.TEMPLATES_DIR || path.join(process.cwd(), 'data', 'templates');

const safe = s =>
  String(s || 'SANS_CODE')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\w.-]+/g, '_')
    .replace(/^\.+/, '') || 'SANS_CODE';
const stamp = iso =>
  String(iso || '')
    .replace(/\D/g, '')
    .slice(0, 14) || '0';
const abs = rel => path.join(TEMPLATES_DIR, ...rel.split('/'));

function relName(row) {
  const dir = safe(row.code);
  // On garde le nom existant tant que le code ne change pas (pas de renommage inutile dans git).
  if (row.backup_file && row.backup_file.split('/')[0] === dir) return row.backup_file;
  return `${dir}/v${row.version}-${stamp(row.created_at)}.json`;
}

function serialize(row) {
  const def = typeof row.def === 'string' ? JSON.parse(row.def) : row.def;
  return (
    JSON.stringify(
      {
        code: row.code,
        version: row.version,
        status: row.status,
        created_at: row.created_at,
        published_at: row.published_at ?? null,
        def,
      },
      null,
      2,
    ) + '\n'
  );
}

function writeAtomic(file, content) {
  try {
    if (fs.readFileSync(file, 'utf8') === content) return;
  } catch {}
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, content, 'utf8');
  fs.renameSync(tmp, file);
}

function removeFile(rel) {
  if (!rel) return;
  try {
    fs.unlinkSync(abs(rel));
  } catch {}
  try {
    fs.rmdirSync(path.dirname(abs(rel)));
  } catch {} // dossier du code, s'il est vide
}

// Écrit (ou met à jour) le fichier JSON d'un modèle. Ne bloque jamais l'application en cas d'erreur disque.
export function backupTemplate(d, id) {
  try {
    const row = d.prepare('SELECT * FROM templates WHERE id = ?').get(id);
    if (!row) return;
    const rel = relName(row);
    writeAtomic(abs(rel), serialize(row));
    if (row.backup_file !== rel) {
      if (row.backup_file) removeFile(row.backup_file);
      d.prepare('UPDATE templates SET backup_file = ? WHERE id = ?').run(rel, id);
    }
  } catch (e) {
    console.error('[backup] modèle', id, e.message);
  }
}

export function backupCode(d, code) {
  for (const { id } of d.prepare('SELECT id FROM templates WHERE code = ?').all(code))
    backupTemplate(d, id);
}

export function removeTemplateBackup(rel) {
  try {
    removeFile(rel);
  } catch (e) {
    console.error('[backup]', e.message);
  }
}

function listFiles() {
  if (!fs.existsSync(TEMPLATES_DIR)) return [];
  const out = [];
  for (const dir of fs.readdirSync(TEMPLATES_DIR, { withFileTypes: true })) {
    if (!dir.isDirectory()) continue;
    for (const f of fs.readdirSync(path.join(TEMPLATES_DIR, dir.name)))
      if (f.endsWith('.json')) out.push(`${dir.name}/${f}`);
  }
  return out.sort();
}

// Démarrage : réimporte les fichiers inconnus de la base, puis sauvegarde les modèles qui n'ont pas encore de fichier.
export function syncTemplates(d) {
  try {
    const known = new Set(
      d
        .prepare('SELECT backup_file FROM templates WHERE backup_file IS NOT NULL')
        .all()
        .map(r => r.backup_file),
    );
    for (const rel of listFiles()) {
      if (known.has(rel)) continue;
      let t;
      try {
        t = JSON.parse(fs.readFileSync(abs(rel), 'utf8'));
      } catch (e) {
        console.error('[backup] fichier illisible', rel, e.message);
        continue;
      }
      if (!t?.code || !t.def?.sections) continue;
      // Même modèle déjà présent localement (ex. brouillons de référence) : on le rattache au fichier au lieu de le dupliquer.
      const same = d
        .prepare(
          'SELECT id FROM templates WHERE code = ? AND version = ? AND def = ? AND backup_file IS NULL',
        )
        .get(t.code, Number(t.version) || 0, JSON.stringify(t.def));
      if (same) {
        d.prepare('UPDATE templates SET backup_file = ? WHERE id = ?').run(rel, same.id);
        continue;
      }
      let status = ['draft', 'published', 'archived'].includes(t.status) ? t.status : 'draft';
      // Un seul modèle publié par code : celui de la base locale reste prioritaire.
      if (
        status === 'published' &&
        d.prepare("SELECT 1 FROM templates WHERE code = ? AND status = 'published'").get(t.code)
      )
        status = 'archived';
      const version =
        Number(t.version) ||
        (d.prepare('SELECT MAX(version) AS v FROM templates WHERE code = ?').get(t.code)?.v ?? 0) +
          1;
      d.prepare(
        'INSERT INTO templates (code, version, status, def, created_at, published_at, backup_file) VALUES (?,?,?,?,?,?,?)',
      ).run(
        t.code,
        version,
        status,
        JSON.stringify(t.def),
        t.created_at || new Date().toISOString(),
        t.published_at ?? null,
        rel,
      );
      console.log('[backup] modèle importé depuis', rel);
    }
    for (const r of d.prepare('SELECT id, backup_file FROM templates').all()) {
      if (!r.backup_file || !fs.existsSync(abs(r.backup_file))) backupTemplate(d, r.id);
    }
  } catch (e) {
    console.error('[backup] synchronisation', e.message);
  }
}
