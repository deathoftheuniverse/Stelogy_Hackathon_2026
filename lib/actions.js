'use server';
import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { db, tx, now, sha256, getUser, getTemplate, getDossier, addEvent, listUsers, setSetting } from './db';
import { currentUser, requireUser, requireAdmin } from './session';
import { validate, publishBlockers } from './formlogic';
import { sendMail, baseUrl } from './mail';
import { prepareDef, createDraft } from './templates';
import { loadReference } from './llm';

const scrypt = (pw, salt) => crypto.scryptSync(pw, salt, 32).toString('hex');
const hashPw = (pw) => { const salt = crypto.randomBytes(16).toString('hex'); return `${salt}:${scrypt(pw, salt)}`; };
const checkPw = (pw, stored) => {
  if (!stored) return false;
  const [salt, h] = stored.split(':');
  return crypto.timingSafeEqual(Buffer.from(h, 'hex'), Buffer.from(scrypt(pw, salt), 'hex'));
};

// ---------- Session / langue ----------
export async function login(formData) {
  (await cookies()).set('uid', String(formData.get('uid')), { httpOnly: true, sameSite: 'lax', path: '/' });
  redirect('/');
}
export async function logout() { (await cookies()).delete('uid'); redirect('/login'); }
export async function setLang(formData) {
  (await cookies()).set('lang', formData.get('lang') === 'en' ? 'en' : 'fr', { path: '/' });
  revalidatePath('/', 'layout');
}

// ---------- Employés / signature ----------
export async function updateUser(formData) {
  await requireAdmin();
  db().prepare('UPDATE users SET name = ?, email = ?, title = ?, role = ? WHERE id = ?')
    .run(formData.get('name'), formData.get('email'), formData.get('title'), formData.get('role'), Number(formData.get('id')));
  revalidatePath('/employees');
}
export async function addUser(formData) {
  await requireAdmin();
  db().prepare('INSERT INTO users (name, email, role, title) VALUES (?,?,?,?)')
    .run(formData.get('name'), formData.get('email'), 'user', formData.get('title'));
  revalidatePath('/employees');
}
export async function saveSignature({ dataUrl, password }) {
  const u = await requireUser();
  if (!dataUrl?.startsWith('data:image/png')) return { error: 'Signature vide.' };
  if (!password || password.length < 4) return { error: 'Mot de passe : 4 caractères minimum.' };
  db().prepare('UPDATE users SET signature = ?, sig_pw_hash = ? WHERE id = ?').run(dataUrl, hashPw(password), u.id);
  return { ok: true };
}

// ---------- Modèles ----------
export async function loadExamples() {
  await requireAdmin();
  for (const c of ['RH1', 'RH2', 'RH8', 'RH9', 'RH10']) createDraft(prepareDef(loadReference(c)));
  redirect('/templates');
}
export async function saveTemplate(id, def) {
  await requireAdmin();
  const t = getTemplate(id);
  if (!t) return { error: 'Modèle introuvable.' };
  if (t.status !== 'draft') {
    // Modifier un modèle publié crée un nouveau brouillon ; la version publiée reste utilisable.
    const newId = createDraft(def);
    return { ok: true, redirect: `/templates/${newId}` };
  }
  db().prepare('UPDATE templates SET def = ? WHERE id = ?').run(JSON.stringify(def), id);
  return { ok: true };
}
export async function publishTemplate(id, def) {
  await requireAdmin();
  const issues = publishBlockers(def, listUsers());
  if (issues.length) return { error: 'Publication impossible', issues };
  tx((d) => {
    d.prepare("UPDATE templates SET status = 'archived' WHERE code = ? AND status = 'published'").run(def.code);
    d.prepare("UPDATE templates SET def = ?, status = 'published', published_at = ? WHERE id = ?").run(JSON.stringify(def), now(), id);
  });
  return { ok: true, redirect: '/templates' };
}

// ---------- Dossiers ----------
function canEdit(d, u) { return d.requester_id === u.id && ['brouillon', 'validation_refusee'].includes(d.status); }

export async function saveDossier({ dossierId, templateId, data, assignees, submit }) {
  const u = await requireUser();
  let d = dossierId ? getDossier(dossierId) : null;
  const t = getTemplate(d ? d.template_id : templateId);
  if (!t || (!d && t.status !== 'published')) return { error: 'Modèle non publié.' };
  if (d && !canEdit(d, u)) return { error: 'Ce dossier ne peut plus être modifié.' };
  if (submit) {
    const errors = validate(t.def, data);
    const missing = t.def.workflow.steps.filter((s, i) => s.assignee === 'choose' && !assignees?.[i]);
    if (missing.length) errors._assignees = `Désignez : ${missing.map((s) => s.role).join(', ')}.`;
    if (Object.keys(errors).length) return { errors };
  }
  const ts = now();
  const id = tx((db_) => {
    let id = d?.id;
    if (!id) {
      id = db_.prepare('INSERT INTO dossiers (template_id, requester_id, status, data, assignees, created_at, updated_at) VALUES (?,?,?,?,?,?,?)')
        .run(t.id, u.id, 'brouillon', '{}', '{}', ts, ts).lastInsertRowid;
    }
    const version = (d?.version ?? 0) + 1;
    const json = JSON.stringify(data);
    db_.prepare('UPDATE dossiers SET data = ?, assignees = ?, version = ?, updated_at = ?, status = ? WHERE id = ?')
      .run(json, JSON.stringify(assignees || {}), version, ts, submit ? 'en_attente_validation' : (d?.status === 'validation_refusee' ? 'validation_refusee' : 'brouillon'), id);
    db_.prepare('INSERT INTO versions (dossier_id, version, data, hash, author_id, created_at) VALUES (?,?,?,?,?,?)')
      .run(id, version, json, sha256(json), u.id, ts);
    return id;
  });
  if (!d) addEvent(id, 'creation', u, `Dossier créé à partir de ${t.code} v${t.version}`);
  addEvent(id, submit ? 'soumission' : 'brouillon', u, submit ? `Version ${(d?.version ?? 0) + 1} soumise pour validation` : `Brouillon enregistré (version ${(d?.version ?? 0) + 1})`);
  if (submit) {
    const val = getUser(t.def.workflow.validator.userId);
    await sendMail(val?.email, `[Stelogy RH] Formulaire à valider : ${t.def.title}`,
      `Bonjour ${val?.name ?? ''},\n\n${u.name} a soumis le formulaire « ${t.def.title} » (dossier n°${id}).\nIl attend votre validation avant le démarrage des signatures :\n${baseUrl()}/dossiers/${id}\n`);
  }
  revalidatePath('/dossiers');
  return { ok: true, redirect: `/dossiers/${id}` };
}

async function inviteStep(stepId) {
  const st = db().prepare('SELECT * FROM steps WHERE id = ?').get(stepId);
  const user = getUser(st.user_id);
  const token = crypto.randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + 7 * 864e5).toISOString();
  db().prepare("UPDATE steps SET status = 'invited', token_hash = ?, token_expires = ?, invited_at = ? WHERE id = ?")
    .run(sha256(token), expires, now(), stepId);
  const d = getDossier(st.dossier_id);
  addEvent(st.dossier_id, 'invitation', null, `Étape ${st.ord} (${st.role}) : invitation envoyée à ${user?.name}`);
  await sendMail(user?.email, `[Stelogy RH] Signature attendue : ${d.frozen.title}`,
    `Bonjour ${user?.name},\n\nVotre signature est attendue en tant que « ${st.role} » sur le dossier n°${d.id} (${d.frozen.title}).\n` +
    `Ouvrez ce lien personnel pour consulter le document et choisir « Signer » ou « Refuser » :\n${baseUrl()}/sign/${token}\n\nCe lien expire le ${expires.slice(0, 10)}.`);
}

export async function validateDossier(formData) {
  const u = await requireUser();
  const id = Number(formData.get('id'));
  const approve = formData.get('decision') === 'approve';
  const reason = String(formData.get('reason') || '');
  const d = getDossier(id);
  const t = getTemplate(d.template_id);
  if (d.status !== 'en_attente_validation' || t.def.workflow.validator.userId !== u.id) return;
  const requester = getUser(d.requester_id);
  if (!approve) {
    db().prepare("UPDATE dossiers SET status = 'validation_refusee', updated_at = ? WHERE id = ?").run(now(), id);
    addEvent(id, 'validation_refusee', u, reason || 'Validation refusée');
    await sendMail(requester.email, `[Stelogy RH] Formulaire refusé : ${t.def.title}`,
      `Bonjour ${requester.name},\n\nVotre formulaire (dossier n°${id}) a été refusé par ${u.name}.\nMotif : ${reason || '—'}\nVous pouvez le corriger et le soumettre à nouveau : ${baseUrl()}/dossiers/${id}\n`);
  } else {
    // Gel : version lisible du contenu validé + empreinte, puis création des étapes de signature.
    const frozen = { code: t.code, templateVersion: t.version, title: t.def.title, def: t.def, data: d.data, dossierVersion: d.version, frozenAt: now() };
    const json = JSON.stringify(frozen);
    const firstId = tx((db_) => {
      db_.prepare("UPDATE dossiers SET frozen = ?, frozen_hash = ?, status = ?, updated_at = ? WHERE id = ?")
        .run(json, sha256(json), t.def.workflow.steps.length ? 'en_signature' : 'termine', now(), id);
      let first = null;
      t.def.workflow.steps.forEach((st, i) => {
        const userId = st.assignee === 'requester' ? d.requester_id : st.assignee === 'user' ? st.userId : Number(d.assignees[i]);
        const sid = db_.prepare("INSERT INTO steps (dossier_id, ord, role, kind, user_id, status) VALUES (?,?,?,?,?, 'waiting')")
          .run(id, i + 1, st.role, st.kind, userId).lastInsertRowid;
        if (i === 0) first = sid;
      });
      return first;
    });
    addEvent(id, 'validation', u, `Formulaire validé ; version ${d.version} figée (empreinte ${sha256(json).slice(0, 12)}…)`);
    if (firstId) await inviteStep(firstId);
    else addEvent(id, 'termine', null, 'Aucune signature requise : dossier terminé');
  }
  revalidatePath(`/dossiers/${id}`);
}

export async function decideStep({ stepId, token, password, decision, decisionData, reason }) {
  const st = db().prepare('SELECT * FROM steps WHERE id = ?').get(stepId);
  if (!st) return { error: 'Étape introuvable.' };
  if (token) {
    if (st.token_hash !== sha256(token)) return { error: 'Lien invalide ou déjà utilisé.' };
    if (new Date(st.token_expires) < new Date()) return { error: 'Lien expiré.' };
  } else {
    const u = await currentUser();
    if (!u || u.id !== st.user_id) return { error: 'Vous n’êtes pas le signataire attendu.' };
  }
  if (st.status !== 'invited') return { error: 'Cette étape n’attend plus de décision.' };
  const signer = getUser(st.user_id);
  if (decision === 'sign') {
    if (!signer.signature) return { error: 'Créez d’abord votre signature (menu « Ma signature »).' };
    if (!checkPw(password || '', signer.sig_pw_hash)) return { error: 'Mot de passe de signature incorrect.' };
  }
  const d = getDossier(st.dossier_id);
  const ts = now();
  // Mise à jour conditionnelle : une double demande ne crée pas de double signature.
  const changed = db().prepare("UPDATE steps SET status = ?, decided_at = ?, signature = ?, decision = ?, reason = ?, token_hash = NULL WHERE id = ? AND status = 'invited'")
    .run(decision === 'sign' ? 'signed' : 'refused', ts, decision === 'sign' ? signer.signature : null, JSON.stringify(decisionData || {}), reason || null, stepId).changes;
  if (changed !== 1) return { error: 'Décision déjà enregistrée.' };
  if (token) setSetting('used:' + sha256(token), ts);
  const requester = getUser(d.requester_id);
  if (decision !== 'sign') {
    db().prepare("UPDATE dossiers SET status = 'signature_refusee', updated_at = ? WHERE id = ?").run(ts, d.id);
    db().prepare("UPDATE steps SET status = 'cancelled' WHERE dossier_id = ? AND status = 'waiting'").run(d.id);
    addEvent(d.id, 'refus', signer, `Signature refusée (étape ${st.ord}, ${st.role})${reason ? ' : ' + reason : ''}`);
    await sendMail(requester.email, `[Stelogy RH] Signature refusée : ${d.frozen.title}`,
      `Bonjour ${requester.name},\n\n${signer.name} (${st.role}) a refusé de signer le dossier n°${d.id}.\nMotif : ${reason || '—'}\n${baseUrl()}/dossiers/${d.id}\n`);
  } else {
    addEvent(d.id, 'signature', signer, `Signé (étape ${st.ord}, ${st.role})`);
    const next = db().prepare("SELECT id FROM steps WHERE dossier_id = ? AND status = 'waiting' ORDER BY ord LIMIT 1").get(d.id);
    if (next) await inviteStep(next.id);
    else {
      db().prepare("UPDATE dossiers SET status = 'termine', updated_at = ? WHERE id = ?").run(ts, d.id);
      addEvent(d.id, 'termine', null, 'Toutes les signatures ont été recueillies');
      await sendMail(requester.email, `[Stelogy RH] Dossier signé : ${d.frozen.title}`,
        `Bonjour ${requester.name},\n\nLe dossier n°${d.id} est entièrement signé. PDF : ${baseUrl()}/dossiers/${d.id}/print\n`);
    }
  }
  revalidatePath(`/dossiers/${d.id}`);
  return { ok: true };
}

export async function addComment(formData) {
  const u = await requireUser();
  const id = Number(formData.get('id'));
  const text = String(formData.get('text') || '').trim();
  if (text) addEvent(id, 'commentaire', u, text);
  revalidatePath(`/dossiers/${id}`);
}

export async function cancelDossier(formData) {
  const u = await requireAdmin();
  const id = Number(formData.get('id'));
  db().prepare("UPDATE dossiers SET status = 'annule', updated_at = ? WHERE id = ?").run(now(), id);
  db().prepare("UPDATE steps SET status = 'cancelled', token_hash = NULL WHERE dossier_id = ? AND status IN ('waiting','invited')").run(id);
  addEvent(id, 'annulation', u, 'Dossier annulé ; liens actifs révoqués');
  revalidatePath(`/dossiers/${id}`);
}

export async function resendInvite(formData) {
  await requireAdmin();
  const st = db().prepare("SELECT * FROM steps WHERE id = ? AND status = 'invited'").get(Number(formData.get('stepId')));
  if (st) await inviteStep(st.id);
  revalidatePath(`/dossiers/${st?.dossier_id}`);
}

// ---------- Paramètres IA ----------
export async function saveLlmSettings(formData) {
  await requireAdmin();
  const { getSetting: gs } = await import('./db');
  const prev = JSON.parse(gs('llm') || '{}');
  const provider = String(formData.get('provider'));
  const key = String(formData.get('apiKey') || '').trim();
  const next = {
    provider,
    model: String(formData.get('model') || '').trim(),
    baseUrl: String(formData.get('baseUrl') || '').trim(),
    apiKey: formData.get('clearKey') ? '' : key || (prev.provider === provider ? prev.apiKey : '') || '',
    fallback: formData.get('fallback') === 'on',
  };
  setSetting('llm', JSON.stringify(next));
  revalidatePath('/settings');
}

export async function testLlm() {
  await requireAdmin();
  const { getLlmConfig, testConnection } = await import('./llm');
  try { return { ok: await testConnection(getLlmConfig()) }; }
  catch (e) { return { error: String(e.message).slice(0, 300) }; }
}
