import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { syncTemplates } from './backup.js';

const DB_PATH = process.env.DB_PATH || path.join(process.cwd(), 'data', 'stelogy.db');

function init(db) {
  db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT, role TEXT NOT NULL DEFAULT 'user', title TEXT, signature TEXT, sig_pw_hash TEXT);
  CREATE TABLE IF NOT EXISTS credentials (user_id INTEGER PRIMARY KEY, hash TEXT NOT NULL, failures INTEGER NOT NULL DEFAULT 0, retry_at INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE IF NOT EXISTS sessions (digest TEXT PRIMARY KEY, user_id INTEGER NOT NULL, expires INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS word_sources (id INTEGER PRIMARY KEY, filename TEXT NOT NULL, body BLOB NOT NULL);
  CREATE TABLE IF NOT EXISTS account_resets (user_id INTEGER PRIMARY KEY, digest TEXT NOT NULL UNIQUE, email TEXT NOT NULL, issued INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS signature_resets (user_id INTEGER PRIMARY KEY, digest TEXT NOT NULL UNIQUE, email TEXT NOT NULL, issued INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS templates (id INTEGER PRIMARY KEY, code TEXT NOT NULL, version INTEGER NOT NULL, status TEXT NOT NULL, def TEXT NOT NULL, created_at TEXT NOT NULL, published_at TEXT);
  CREATE TABLE IF NOT EXISTS dossiers (id INTEGER PRIMARY KEY, template_id INTEGER NOT NULL, requester_id INTEGER NOT NULL, status TEXT NOT NULL, data TEXT NOT NULL, assignees TEXT NOT NULL DEFAULT '{}', version INTEGER NOT NULL DEFAULT 0, frozen TEXT, frozen_hash TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS versions (id INTEGER PRIMARY KEY, dossier_id INTEGER NOT NULL, version INTEGER NOT NULL, data TEXT NOT NULL, hash TEXT NOT NULL, author_id INTEGER, created_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS steps (id INTEGER PRIMARY KEY, dossier_id INTEGER NOT NULL, ord INTEGER NOT NULL, role TEXT NOT NULL, kind TEXT NOT NULL, user_id INTEGER, status TEXT NOT NULL, token_hash TEXT, token_expires TEXT, invited_at TEXT, decided_at TEXT, signature TEXT, decision TEXT, reason TEXT);
  CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY, dossier_id INTEGER NOT NULL, type TEXT NOT NULL, actor_id INTEGER, actor_label TEXT, message TEXT, created_at TEXT NOT NULL, prev_hash TEXT, hash TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS outbox (id INTEGER PRIMARY KEY, to_addr TEXT, subject TEXT, body TEXT, status TEXT, preview_url TEXT, created_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
  CREATE TABLE IF NOT EXISTS attempts (id INTEGER PRIMARY KEY, dossier_id INTEGER NOT NULL, attempt INTEGER NOT NULL, version INTEGER NOT NULL, frozen TEXT, frozen_hash TEXT, outcome TEXT NOT NULL, refusals TEXT, created_at TEXT NOT NULL);
  `);
  // Migrations des circuits de signature.
  const cols = t =>
    db
      .prepare(`PRAGMA table_info(${t})`)
      .all()
      .map(c => c.name);
  if (!cols('credentials').includes('username'))
    db.exec('ALTER TABLE credentials ADD COLUMN username TEXT COLLATE NOCASE');
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS credential_username ON credentials(username)');
  if (!cols('templates').includes('source_id'))
    db.exec('ALTER TABLE templates ADD COLUMN source_id INTEGER');
  if (!cols('templates').includes('backup_file'))
    db.exec('ALTER TABLE templates ADD COLUMN backup_file TEXT');
  if (!cols('steps').includes('level')) db.exec('ALTER TABLE steps ADD COLUMN level INTEGER');
  if (!cols('steps').includes('signer_name')) {
    db.exec(`ALTER TABLE steps ADD COLUMN signer_name TEXT;
      UPDATE steps SET signer_name = (SELECT name FROM users WHERE users.id = steps.user_id);`);
  }
  if (!cols('steps').includes('attempt'))
    db.exec('ALTER TABLE steps ADD COLUMN attempt INTEGER NOT NULL DEFAULT 1');
  if (!cols('dossiers').includes('origin')) db.exec('ALTER TABLE dossiers ADD COLUMN origin TEXT');
  if (!cols('dossiers').includes('attempt'))
    db.exec('ALTER TABLE dossiers ADD COLUMN attempt INTEGER NOT NULL DEFAULT 1');
  // Legacy auto-publications had no publication date. Keep the version for existing dossiers.
  db.prepare(
    "UPDATE templates SET status = 'archived' WHERE status = 'published' AND published_at IS NULL AND json_extract(def, '$.autoPublished') IS NOT NULL",
  ).run();
  seedUsers(db);
  seedDemoCredentials(db);
  syncTemplates(db); // fichiers data/templates/*.json ⇄ base locale
}

// Démo (hackathon) : tous les comptes partagent le mot de passe DEMO_PASSWORD (12345 par défaut), stocké haché.
// Les comptes sans mot de passe le reçoivent ; une seule fois par base, les mots de passe aléatoires générés
// auparavant sont aussi remplacés pour que toute l'équipe se connecte de la même façon.
// DEMO_PASSWORD= (vide) dans .env.local désactive ce comportement (installation réelle).
function seedDemoCredentials(db) {
  const pw = process.env.DEMO_PASSWORD ?? '12345';
  if (!pw) return;
  const hash = () => {
    const salt = crypto.randomBytes(16).toString('hex');
    return `${salt}:${crypto.scryptSync(pw, salt, 32).toString('hex')}`;
  };
  const once = !db.prepare("SELECT 1 FROM settings WHERE key = 'demo_passwords_v1'").get();
  db.exec('BEGIN');
  try {
    if (once) db.prepare('UPDATE credentials SET hash = ?, failures = 0, retry_at = 0').run(hash());
    let hr = db.prepare("SELECT user_id FROM credentials WHERE username = 'hr@gmail.com'").get();
    if (!hr && !db.prepare("SELECT 1 FROM users WHERE lower(email) = 'hr@gmail.com'").get()) {
      const id = Number(
        db
          .prepare(
            "INSERT INTO users (name, email, role, title) VALUES ('RH', NULL, 'hr', 'Ressources humaines')",
          )
          .run().lastInsertRowid,
      );
      db.prepare(
        "INSERT INTO credentials (user_id, hash, username) VALUES (?, ?, 'hr@gmail.com')",
      ).run(id, hash());
    }
    for (const u of db
      .prepare(
        'SELECT id FROM users WHERE email IS NOT NULL AND id NOT IN (SELECT user_id FROM credentials)',
      )
      .all()) {
      db.prepare('INSERT INTO credentials (user_id, hash) VALUES (?, ?)').run(u.id, hash());
    }
    if (once)
      db.prepare(
        "INSERT INTO settings (key, value) VALUES ('demo_passwords_v1', ?) ON CONFLICT(key) DO NOTHING",
      ).run(new Date().toISOString());
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

// Comptes de démonstration : noms et fonctions de la présentation institutionnelle Stelogy
// et des formulaires Word (DRH, DAF). Adresses fictives @example.com, modifiables dans « Employés ».
const SEED_VERSION = '2';
const SEED = [
  ['Franck FANGUEIRO', 'admin', 'DRH'],
  ['Muriel COULANGES', 'user', 'Directeur des Opérations Clients'],
  ['Jean-Philippe POIRAULT', 'user', 'CEO Groupe Stelogy'],
  ['Guillaume DU ROURE', 'user', 'Directeur Commercial PME'],
  [
    'Nathalie FEUTRIE',
    'user',
    'Directeur Commercial Comptes stratégiques, ETI-GC et Ventes Indirectes',
  ],
  ['Christophe JARDIN', 'user', 'Directeur Intégration et Transformation'],
  ['Bruno WEINREICH', 'user', 'Chief Technical Officer (CTO)'],
  ['Olivier GROSJEANNE', 'user', 'Chief Financial Officer (CFO)'],
  ['Christophe MAISONNEUVE', 'user', 'DAF'],
  ['Rodolphe SCHOTT', 'user', 'DAF'],
  ['Philippe YEVDOCHENKO', 'user', 'Direction ORDAGO'],
  ['Jérôme COULANGES', 'user', 'Direction ORDAGO'],
  ['Martial DELPUECH', 'user', 'Directeur Ventes Indirectes & Wholesale'],
  ['Stéphane DESPOIS', 'user', 'Directeur Commercial Comptes stratégiques'],
];
const demoEmail = name =>
  name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '.')
    .replace(/[^a-z.-]/g, '') + '@example.com';

function seedUsers(db) {
  const v = db.prepare("SELECT value FROM settings WHERE key = 'seed_version'").get()?.value;
  if (v === SEED_VERSION) return;
  // Remplace les comptes de démo tant qu'aucun dossier n'existe (sinon on ne touche à rien).
  const dossiers = db.prepare('SELECT COUNT(*) AS n FROM dossiers').get().n;
  if (dossiers > 0) return;
  db.exec('DELETE FROM users');
  const ins = db.prepare('INSERT INTO users (name, email, role, title) VALUES (?, ?, ?, ?)');
  for (const [name, role, title] of SEED) ins.run(name, demoEmail(name), role, title);
  db.prepare(
    "INSERT INTO settings (key, value) VALUES ('seed_version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
  ).run(SEED_VERSION);
}

export function db() {
  if (!globalThis.__stelogyDb) {
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
    const d = new DatabaseSync(DB_PATH);
    init(d);
    globalThis.__stelogyDb = d;
  }
  return globalThis.__stelogyDb;
}

export const now = () => new Date().toISOString();
export const sha256 = s => crypto.createHash('sha256').update(s).digest('hex');

export function tx(fn) {
  const d = db();
  d.exec('BEGIN IMMEDIATE');
  try {
    const r = fn(d);
    d.exec('COMMIT');
    return r;
  } catch (e) {
    d.exec('ROLLBACK');
    throw e;
  }
}

export function getUser(id) {
  return id ? db().prepare('SELECT * FROM users WHERE id = ?').get(id) : null;
}
export function listUsers() {
  return db().prepare('SELECT * FROM users ORDER BY id').all();
}

export function getTemplate(id) {
  const t = db().prepare('SELECT * FROM templates WHERE id = ?').get(id);
  return t ? { ...t, def: JSON.parse(t.def) } : null;
}

export function getDossier(id) {
  const d = db().prepare('SELECT * FROM dossiers WHERE id = ?').get(id);
  if (!d) return null;
  return {
    ...d,
    data: JSON.parse(d.data),
    assignees: JSON.parse(d.assignees),
    frozen: d.frozen ? JSON.parse(d.frozen) : null,
    origin: d.origin ? JSON.parse(d.origin) : null,
  };
}

// Journal chaîné : chaque événement contient l'empreinte du précédent (détection des modifications).
export function addEvent(dossierId, type, actor, message) {
  const d = db();
  const prev = d
    .prepare('SELECT hash FROM events WHERE dossier_id = ? ORDER BY id DESC LIMIT 1')
    .get(dossierId);
  const created = now();
  const actorId = actor?.id ?? null;
  const actorLabel = actor?.name ?? actor?.label ?? 'Système';
  const prevHash = prev?.hash ?? '';
  const hash = sha256(
    JSON.stringify([prevHash, dossierId, type, actorId, actorLabel, message ?? '', created]),
  );
  d.prepare(
    'INSERT INTO events (dossier_id, type, actor_id, actor_label, message, created_at, prev_hash, hash) VALUES (?,?,?,?,?,?,?,?)',
  ).run(dossierId, type, actorId, actorLabel, message ?? '', created, prevHash, hash);
}

export function verifyEvents(dossierId) {
  const rows = db().prepare('SELECT * FROM events WHERE dossier_id = ? ORDER BY id').all(dossierId);
  let prev = '';
  for (const e of rows) {
    const h = sha256(
      JSON.stringify([
        prev,
        e.dossier_id,
        e.type,
        e.actor_id,
        e.actor_label,
        e.message ?? '',
        e.created_at,
      ]),
    );
    if (e.prev_hash !== prev || e.hash !== h) return false;
    prev = e.hash;
  }
  return true;
}

export function getSetting(k) {
  return db().prepare('SELECT value FROM settings WHERE key = ?').get(k)?.value ?? null;
}
export function setSetting(k, v) {
  db()
    .prepare(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    )
    .run(k, v);
}
