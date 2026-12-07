import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';

const DB_PATH = process.env.DB_PATH || path.join(process.cwd(), 'data', 'stelogy.db');

function init(db) {
  db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT, role TEXT NOT NULL DEFAULT 'user', title TEXT, signature TEXT, sig_pw_hash TEXT);
  CREATE TABLE IF NOT EXISTS templates (id INTEGER PRIMARY KEY, code TEXT NOT NULL, version INTEGER NOT NULL, status TEXT NOT NULL, def TEXT NOT NULL, created_at TEXT NOT NULL, published_at TEXT);
  CREATE TABLE IF NOT EXISTS dossiers (id INTEGER PRIMARY KEY, template_id INTEGER NOT NULL, requester_id INTEGER NOT NULL, status TEXT NOT NULL, data TEXT NOT NULL, assignees TEXT NOT NULL DEFAULT '{}', version INTEGER NOT NULL DEFAULT 0, frozen TEXT, frozen_hash TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS versions (id INTEGER PRIMARY KEY, dossier_id INTEGER NOT NULL, version INTEGER NOT NULL, data TEXT NOT NULL, hash TEXT NOT NULL, author_id INTEGER, created_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS steps (id INTEGER PRIMARY KEY, dossier_id INTEGER NOT NULL, ord INTEGER NOT NULL, role TEXT NOT NULL, kind TEXT NOT NULL, user_id INTEGER, status TEXT NOT NULL, token_hash TEXT, token_expires TEXT, invited_at TEXT, decided_at TEXT, signature TEXT, decision TEXT, reason TEXT);
  CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY, dossier_id INTEGER NOT NULL, type TEXT NOT NULL, actor_id INTEGER, actor_label TEXT, message TEXT, created_at TEXT NOT NULL, prev_hash TEXT, hash TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS outbox (id INTEGER PRIMARY KEY, to_addr TEXT, subject TEXT, body TEXT, status TEXT, preview_url TEXT, created_at TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);
  `);
  const n = db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
  if (n === 0) {
    const ins = db.prepare('INSERT INTO users (name, email, role, title) VALUES (?, ?, ?, ?)');
    // Comptes de démonstration : adresses fictives, modifiables dans « Employés ».
    ins.run('Claire Martin', 'claire.rh@example.com', 'admin', 'Gestionnaire RH');
    ins.run('Hugo Bernard', 'hugo.bernard@example.com', 'user', 'Chef de projet');
    ins.run('Paul Durand', 'paul.durand@example.com', 'user', 'Directeur');
    ins.run('Franck FANGUEIRO', '', 'user', 'DRH');
    ins.run('Christophe MAISONNEUVE', '', 'user', 'DAF');
    ins.run('Rodolphe SCHOTT', '', 'user', 'DAF');
  }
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
export const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

export function tx(fn) {
  const d = db();
  d.exec('BEGIN IMMEDIATE');
  try { const r = fn(d); d.exec('COMMIT'); return r; }
  catch (e) { d.exec('ROLLBACK'); throw e; }
}

export function getUser(id) { return id ? db().prepare('SELECT * FROM users WHERE id = ?').get(id) : null; }
export function listUsers() { return db().prepare('SELECT * FROM users ORDER BY id').all(); }

export function getTemplate(id) {
  const t = db().prepare('SELECT * FROM templates WHERE id = ?').get(id);
  return t ? { ...t, def: JSON.parse(t.def) } : null;
}

export function getDossier(id) {
  const d = db().prepare('SELECT * FROM dossiers WHERE id = ?').get(id);
  if (!d) return null;
  return { ...d, data: JSON.parse(d.data), assignees: JSON.parse(d.assignees), frozen: d.frozen ? JSON.parse(d.frozen) : null };
}

// Journal chaîné : chaque événement contient l'empreinte du précédent (détection des modifications).
export function addEvent(dossierId, type, actor, message) {
  const d = db();
  const prev = d.prepare('SELECT hash FROM events WHERE dossier_id = ? ORDER BY id DESC LIMIT 1').get(dossierId);
  const created = now();
  const actorId = actor?.id ?? null;
  const actorLabel = actor?.name ?? actor?.label ?? 'Système';
  const prevHash = prev?.hash ?? '';
  const hash = sha256(JSON.stringify([prevHash, dossierId, type, actorId, actorLabel, message ?? '', created]));
  d.prepare('INSERT INTO events (dossier_id, type, actor_id, actor_label, message, created_at, prev_hash, hash) VALUES (?,?,?,?,?,?,?,?)')
    .run(dossierId, type, actorId, actorLabel, message ?? '', created, prevHash, hash);
}

export function verifyEvents(dossierId) {
  const rows = db().prepare('SELECT * FROM events WHERE dossier_id = ? ORDER BY id').all(dossierId);
  let prev = '';
  for (const e of rows) {
    const h = sha256(JSON.stringify([prev, e.dossier_id, e.type, e.actor_id, e.actor_label, e.message ?? '', e.created_at]));
    if (e.prev_hash !== prev || e.hash !== h) return false;
    prev = e.hash;
  }
  return true;
}

export function getSetting(k) { return db().prepare('SELECT value FROM settings WHERE key = ?').get(k)?.value ?? null; }
export function setSetting(k, v) { db().prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(k, v); }
