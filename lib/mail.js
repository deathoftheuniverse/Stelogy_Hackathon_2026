import nodemailer from 'nodemailer';
import { db, now, getSetting, setSetting } from './db';

// SMTP : variables SMTP_HOST/SMTP_PORT/SMTP_USER/SMTP_PASS si définies,
// sinon boîte jetable Ethereal (https://ethereal.email) créée automatiquement.
async function transport() {
  if (process.env.SMTP_HOST) {
    return nodemailer.createTransport({ host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT || 587), secure: process.env.SMTP_SECURE === 'true', ignoreTLS: process.env.SMTP_IGNORE_TLS === 'true',
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined });
  }
  let acc = getSetting('ethereal');
  if (!acc) {
    const a = await nodemailer.createTestAccount();
    acc = JSON.stringify({ user: a.user, pass: a.pass });
    setSetting('ethereal', acc);
  }
  const { user, pass } = JSON.parse(acc);
  return nodemailer.createTransport({ host: 'smtp.ethereal.email', port: 587, auth: { user, pass } });
}

export async function sendMail(to, subject, text) {
  const id = db().prepare('INSERT INTO outbox (to_addr, subject, body, status, created_at) VALUES (?,?,?,?,?)')
    .run(to || '(aucune adresse)', subject, text.replace(/\/sign\/[\w-]+/g, '/sign/••••••'), 'en attente', now()).lastInsertRowid;
  if (!to) { db().prepare('UPDATE outbox SET status = ? WHERE id = ?').run('non envoyé : adresse manquante', id); return; }
  try {
    const tr = await transport();
    const info = await tr.sendMail({ from: process.env.MAIL_FROM || 'Stelogy RH <no-reply@stelogy.test>', to, subject, text });
    db().prepare('UPDATE outbox SET status = ?, preview_url = ? WHERE id = ?').run('envoyé', nodemailer.getTestMessageUrl(info) || null, id);
  } catch (e) {
    // Un échec d'envoi n'avance pas le circuit : visible dans « E-mails envoyés », renvoi possible.
    db().prepare('UPDATE outbox SET status = ? WHERE id = ?').run('échec : ' + String(e.message).slice(0, 120), id);
  }
}

export const baseUrl = () => process.env.BASE_URL || 'http://localhost:3000';
