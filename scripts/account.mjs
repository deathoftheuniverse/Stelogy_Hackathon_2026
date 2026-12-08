import { randomBytes, scryptSync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { tx } from '../lib/db.js';

const hrLogin = 'hr@gmail.com';
const target = process.argv[2]?.trim();
const provided = process.argv.includes('--stdin');
// Sans --stdin : mot de passe de démo commun (DEMO_PASSWORD, 12345 par défaut) ; --random pour en générer un.
const password = provided
  ? readFileSync(0, 'utf8').replace(/\r?\n$/, '')
  : process.argv.includes('--random')
    ? randomBytes(21).toString('base64url')
    : process.env.DEMO_PASSWORD || '12345';
if (!target || !password || password.length > 256)
  throw Error('Provide an email or --hr and a valid password.');
const salt = randomBytes(16).toString('hex');
const hash = salt + ':' + scryptSync(password, salt, 32).toString('hex');
tx(d => {
  let id;
  if (target === '--hr') {
    const accounts = d
      .prepare(
        "SELECT u.id,u.role FROM credentials c JOIN users u ON u.id=c.user_id WHERE c.username IN (?, 'hr')",
      )
      .all(hrLogin);
    if (accounts.length > 1) throw Error('Multiple primary HR accounts.');
    const existing = accounts[0];
    if (
      d
        .prepare('SELECT 1 FROM users WHERE lower(email)=? AND id<>?')
        .get(hrLogin, existing?.id ?? -1)
    )
      throw Error('The HR login is already in use.');
    if (existing && existing.role !== 'hr') throw Error('The hr login belongs to another role.');
    id =
      existing?.id ||
      Number(
        d
          .prepare(
            "INSERT INTO users(name,email,role,title) VALUES('RH',NULL,'hr','Ressources humaines')",
          )
          .run().lastInsertRowid,
      );
  } else {
    const matches = d.prepare('SELECT id FROM users WHERE lower(email)=lower(?)').all(target);
    if (matches.length !== 1) throw Error('Provide the unique email of an existing employee.');
    id = matches[0].id;
  }
  d.prepare(
    `INSERT INTO credentials(user_id,hash,username) VALUES(?,?,?)
    ON CONFLICT(user_id) DO UPDATE SET username=coalesce(excluded.username, credentials.username), hash=excluded.hash, failures=0, retry_at=0`,
  ).run(id, hash, target === '--hr' ? hrLogin : null);
  d.prepare('DELETE FROM account_resets WHERE user_id=?').run(id);
  d.prepare('DELETE FROM sessions WHERE user_id=?').run(id);
});
if (!provided) console.log(password);
