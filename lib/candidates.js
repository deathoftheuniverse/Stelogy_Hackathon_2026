import { db, now, tx } from './db.js';

// Separate intake: external candidates never become internal users or signers.
function storage() {
  const connection = db();
  connection.exec(`CREATE TABLE IF NOT EXISTS candidate_applications (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL,
    phone TEXT NOT NULL, position TEXT NOT NULL, experience TEXT NOT NULL,
    created_at TEXT NOT NULL
  ); CREATE INDEX IF NOT EXISTS candidate_received_idx ON candidate_applications(created_at);`);
  return connection;
}

export function validateCandidate(form) {
  const limits = { name: 120, email: 254, phone: 40, position: 150, experience: 3000 };
  const data = {};
  for (const [key, limit] of Object.entries(limits)) {
    const value = form.get(key);
    if (typeof value !== 'string' || value.length > limit || value.includes('\0')) return null;
    data[key] = value.trim();
  }
  if (
    !data.name ||
    !data.position ||
    !data.experience ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)
  )
    return null;
  if (form.get('notice') !== 'yes' || form.get('website') !== '') return null;
  data.email = data.email.toLowerCase();
  return data;
}

export function submitCandidate(form) {
  const data = validateCandidate(form);
  if (!data) return 'invalid';
  storage();
  return tx(connection => {
    const since = new Date(Date.now() - 3600000).toISOString();
    const total = connection
      .prepare('SELECT COUNT(*) AS n FROM candidate_applications WHERE created_at >= ?')
      .get(since).n;
    const same = connection
      .prepare(
        'SELECT COUNT(*) AS n FROM candidate_applications WHERE created_at >= ? AND email = ?',
      )
      .get(since, data.email).n;
    if (total >= 30 || same >= 3) return 'limited';
    connection
      .prepare(
        'INSERT INTO candidate_applications (name,email,phone,position,experience,created_at) VALUES (?,?,?,?,?,?)',
      )
      .run(data.name, data.email, data.phone, data.position, data.experience, now());
    return 'sent';
  });
}

export function listCandidates(user) {
  if (!['hr', 'admin'].includes(user?.role)) throw new Error('Forbidden');
  return storage().prepare('SELECT * FROM candidate_applications ORDER BY id DESC LIMIT 200').all();
}
