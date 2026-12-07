import nodemailer from 'nodemailer';
import { db, now, getSetting, setSetting } from './db';
import { bi } from './i18n';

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
    .run(to || '(aucune adresse)', subject, text.replace(/\/sign\/[\w-]+/g, '/sign/••••••'), bi('en attente', 'pending'), now()).lastInsertRowid;
  if (!to) { db().prepare('UPDATE outbox SET status = ? WHERE id = ?').run(bi('non envoyé : adresse manquante', 'not sent: missing address'), id); return false; }
  try {
    const tr = await transport();
    const info = await tr.sendMail({ from: process.env.MAIL_FROM || 'Stelogy RH <no-reply@stelogy.test>', to, subject, text });
    db().prepare('UPDATE outbox SET status = ?, preview_url = ? WHERE id = ?').run(bi('envoyé', 'sent'), nodemailer.getTestMessageUrl(info) || null, id);
    return true;
  } catch (e) {
    // Un échec d'envoi n'avance pas le circuit : visible dans « E-mails envoyés », renvoi possible.
    db().prepare('UPDATE outbox SET status = ? WHERE id = ?').run(bi('échec : ' + String(e.message).slice(0, 120), 'failed: ' + String(e.message).slice(0, 120)), id);
    return false;
  }
}

// Reset links must reach the owner's mailbox and must never appear in the outbox or a preview.
export async function sendSignatureReset(to, token) {
  const link = new URL('/signatures/reset', baseUrl());
  link.hash = token;
  const smtp = await transport();
  await smtp.sendMail({ from: process.env.MAIL_FROM || 'Stelogy RH <no-reply@stelogy.test>', to,
    subject: 'Stelogy RH — Réinitialisation du mot de passe de signature / Signature password reset',
    text: `Choisissez votre nouveau mot de passe dans les 30 minutes. / Choose your new password within 30 minutes.\n\n${link.href}` });
}

export const baseUrl = () => process.env.BASE_URL || 'http://localhost:3000';
