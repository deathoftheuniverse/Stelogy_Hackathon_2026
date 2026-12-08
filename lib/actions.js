'use server';
import { validSignature } from './signature-image';
import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import {
  db,
  tx,
  now,
  sha256,
  getUser,
  getTemplate,
  getDossier,
  addEvent,
  listUsers,
  setSetting,
  getSetting,
} from './db';
import { canView } from './queries';
import {
  canCreateProcesses,
  requireProcessManager,
  currentUser,
  requireUser,
  requireAdmin,
  getL,
} from './session';
import { bi } from './i18n';

// E-mails bilingues : français puis anglais.
const mail2 = (to, [sf, se], [bf, be]) =>
  sendMail(to, `${sf} / ${se}`, `${bf}\n\n——— English ———\n\n${be}`);
import {
  validate,
  validateAttachments,
  publishBlockers,
  stepLevel,
  canEditDossier,
} from './formlogic';
import { sendMail, sendPasswordReset, baseUrl } from './mail';
import { prepareDef, createDraft } from './templates';
import { backupTemplate, backupCode, removeTemplateBackup } from './backup';
import { loadReference } from './llm';

const scrypt = (pw, salt) => crypto.scryptSync(pw, salt, 32).toString('hex');
const hashPw = pw => {
  const salt = crypto.randomBytes(16).toString('hex');
  return `${salt}:${scrypt(pw, salt)}`;
};
const checkPw = (pw, stored) => {
  if (!stored) return false;
  const [salt, h] = stored.split(':');
  return crypto.timingSafeEqual(Buffer.from(h, 'hex'), Buffer.from(scrypt(pw, salt), 'hex'));
};

// ---------- Session / langue ----------
export async function login(formData) {
  const loginName = String(formData.get('login') || formData.get('email') || '').trim();
  const password = String(formData.get('password') || '');
  const rows = db()
    .prepare(
      'SELECT c.* FROM credentials c JOIN users u ON u.id=c.user_id WHERE lower(u.email)=lower(?) OR c.username=? COLLATE NOCASE',
    )
    .all(loginName, loginName);
  const account = rows.length === 1 ? rows[0] : null;
  const time = Date.now();
  if (!account || account.retry_at > time || password.length > 256) redirect('/login?invalid=1');
  if (!checkPw(password, account.hash)) {
    const failures = (account.retry_at ? 0 : account.failures) + 1;
    db()
      .prepare('UPDATE credentials SET failures=?, retry_at=? WHERE user_id=?')
      .run(failures, failures >= 5 ? time + 300000 : 0, account.user_id);
    redirect('/login?invalid=1');
  }
  const token = crypto.randomBytes(32).toString('base64url');
  tx(d => {
    d.prepare('UPDATE credentials SET failures=0,retry_at=0 WHERE user_id=?').run(account.user_id);
    d.prepare('DELETE FROM sessions WHERE expires<=?').run(time);
    d.prepare('INSERT INTO sessions VALUES(?,?,?)').run(
      sha256(token),
      account.user_id,
      time + 8 * 3600000,
    );
    markActivated(d, account.user_id);
  });
  (await cookies()).set('session', token, {
    httpOnly: true,
    secure: baseUrl().startsWith('https://'),
    sameSite: 'lax',
    path: '/',
    maxAge: 28800,
  });
  redirect('/');
}

// Un compte est « activé » dès qu'il s'est connecté une fois ou a choisi son mot de passe.
const markActivated = (d, userId) =>
  d
    .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO NOTHING')
    .run('activated:' + userId, now());

// Première connexion depuis une invitation à signer : le lien personnel (comme un lien de
// réinitialisation) permet au signataire de choisir le mot de passe de son compte, puis de signer.
export async function activateAccount({ token, password, confirm, accept }) {
  const { L } = await getL();
  const invalid = {
    error: L(
      'Lien invalide ou expiré. Demandez un nouvel envoi aux RH.',
      'Invalid or expired link. Ask HR to send a new one.',
    ),
  };
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) return invalid;
  if (typeof password !== 'string' || password.length < 8 || password.length > 256)
    return {
      error: L(
        'Choisissez un mot de passe de 8 à 256 caractères.',
        'Choose a password with 8 to 256 characters.',
      ),
    };
  if (password !== confirm)
    return {
      error: L('Les deux mots de passe ne correspondent pas.', 'The two passwords do not match.'),
    };
  if (!accept)
    return {
      error: L(
        'Acceptez les conditions d’utilisation de la signature électronique.',
        'Accept the electronic signature terms of use.',
      ),
    };
  const session = crypto.randomBytes(32).toString('base64url');
  const res = tx(d => {
    const st = d.prepare('SELECT * FROM steps WHERE token_hash = ?').get(sha256(token));
    if (!st || st.status !== 'invited' || !st.user_id || new Date(st.token_expires) < new Date())
      return invalid;
    if (d.prepare('SELECT 1 FROM settings WHERE key = ?').get('activated:' + st.user_id))
      return { error: L('Ce compte est déjà activé.', 'This account is already activated.') };
    d.prepare(
      'INSERT INTO credentials (user_id, hash) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET hash = excluded.hash, failures = 0, retry_at = 0',
    ).run(st.user_id, hashPw(password));
    d.prepare('DELETE FROM sessions WHERE user_id = ?').run(st.user_id);
    d.prepare('INSERT INTO sessions VALUES(?,?,?)').run(
      sha256(session),
      st.user_id,
      Date.now() + 8 * 3600000,
    );
    markActivated(d, st.user_id);
    return { ok: true, st };
  });
  if (!res.ok) return res;
  addEvent(
    res.st.dossier_id,
    'account',
    getUser(res.st.user_id),
    bi(
      'Première connexion : compte activé depuis l’invitation',
      'First sign-in: account activated from the invitation',
    ),
  );
  (await cookies()).set('session', session, {
    httpOnly: true,
    secure: baseUrl().startsWith('https://'),
    sameSite: 'lax',
    path: '/',
    maxAge: 28800,
  });
  return { ok: true };
}
export async function requestAccountReset(formData) {
  if (!process.env.SMTP_HOST) redirect('/login?recovery=unavailable');
  const loginName = String(formData.get('login') || '').trim();
  const accounts = db()
    .prepare(
      `SELECT u.id,u.email FROM credentials c JOIN users u ON u.id=c.user_id
    WHERE lower(u.email)=lower(?) OR c.username=? COLLATE NOCASE`,
    )
    .all(loginName, loginName);
  const account = accounts.length === 1 ? accounts[0] : null;
  if (account?.email && /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(account.email)) {
    const token = crypto.randomBytes(32).toString('base64url');
    const digest = sha256(token);
    const stored = db()
      .prepare(
        `INSERT INTO account_resets(user_id,digest,email,issued) VALUES(?,?,?,?)
      ON CONFLICT(user_id) DO UPDATE SET digest=excluded.digest,email=excluded.email,issued=excluded.issued
      WHERE account_resets.issued <= excluded.issued - 60000`,
      )
      .run(account.id, digest, account.email, Date.now());
    if (stored.changes) {
      try {
        await sendPasswordReset(account.email, token, 'account');
      } catch {
        db().prepare('DELETE FROM account_resets WHERE digest=?').run(digest);
      }
    }
  }
  redirect('/login?recovery=requested');
}

export async function resetAccountPassword(token, password) {
  const { L } = await getL();
  const invalid = {
    error: L(
      'Lien invalide ou expiré. Demandez un nouveau lien.',
      'Invalid or expired link. Request a new link.',
    ),
  };
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) return invalid;
  if (typeof password !== 'string' || password.length < 8 || password.length > 256)
    return {
      error: L(
        'Choisissez un mot de passe de 8 à 256 caractères.',
        'Choose a password with 8 to 256 characters.',
      ),
    };
  return tx(d => {
    const row = d
      .prepare('DELETE FROM account_resets WHERE digest=? AND issued>? RETURNING user_id,email')
      .get(sha256(token), Date.now() - 1800000);
    if (!row || getUser(row.user_id)?.email !== row.email) return invalid;
    const updated = d
      .prepare('UPDATE credentials SET hash=?, failures=0, retry_at=0 WHERE user_id=?')
      .run(hashPw(password), row.user_id);
    if (!updated.changes) return invalid;
    d.prepare('DELETE FROM sessions WHERE user_id=?').run(row.user_id);
    return { ok: true };
  });
}
export async function logout() {
  const jar = await cookies();
  db()
    .prepare('DELETE FROM sessions WHERE digest=?')
    .run(sha256(jar.get('session')?.value || ''));
  jar.delete('session');
  redirect('/login');
}
export async function setLang(formData) {
  (await cookies()).set('lang', formData.get('lang') === 'en' ? 'en' : 'fr', { path: '/' });
  revalidatePath('/', 'layout');
}

export async function setTheme(formData) {
  (await cookies()).set('theme', formData.get('theme') === 'dark' ? 'dark' : 'light', {
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
  });
  revalidatePath('/', 'layout');
}

// ---------- Employés / signature ----------
export async function updateUser(formData) {
  await requireAdmin();
  db()
    .prepare('UPDATE users SET name = ?, email = ?, title = ?, role = ? WHERE id = ?')
    .run(
      formData.get('name'),
      formData.get('email'),
      formData.get('title'),
      formData.get('role'),
      Number(formData.get('id')),
    );
  revalidatePath('/employees');
}
export async function addUser(formData) {
  await requireAdmin();
  db()
    .prepare('INSERT INTO users (name, email, role, title) VALUES (?,?,?,?)')
    .run(formData.get('name'), formData.get('email'), 'user', formData.get('title'));
  revalidatePath('/employees');
}
export async function saveSignature({ dataUrl, password }) {
  const u = await requireUser();
  const { L } = await getL();
  if (!(await validSignature(dataUrl))) return { error: L('Signature vide.', 'Empty signature.') };
  if (!password || password.length < 4)
    return { error: L('Mot de passe : 4 caractères minimum.', 'Password: at least 4 characters.') };
  if (u.sig_pw_hash && !checkPw(password, u.sig_pw_hash))
    return { error: L('Mot de passe de signature incorrect.', 'Incorrect signature password.') };
  db()
    .prepare('UPDATE users SET signature = ?, sig_pw_hash = ? WHERE id = ?')
    .run(dataUrl, u.sig_pw_hash || hashPw(password), u.id);
  return { ok: true };
}

export async function requestSignatureReset() {
  const u = await requireUser();
  const { L } = await getL();
  if (!u.sig_pw_hash || !u.email)
    return {
      error: L(
        'Une signature et une adresse e-mail sont nécessaires.',
        'A signature and email address are required.',
      ),
    };
  if (!process.env.SMTP_HOST)
    return {
      error: L(
        'Demandez aux RH de configurer le serveur SMTP.',
        'Ask HR to configure the SMTP server.',
      ),
    };
  const token = crypto.randomBytes(32).toString('base64url');
  const digest = sha256(token);
  const issued = Date.now();
  const stored = db()
    .prepare(
      `INSERT INTO signature_resets(user_id,digest,email,issued) VALUES(?,?,?,?)
    ON CONFLICT(user_id) DO UPDATE SET digest=excluded.digest,email=excluded.email,issued=excluded.issued
    WHERE signature_resets.issued <= excluded.issued - 60000`,
    )
    .run(u.id, digest, u.email, issued);
  if (!stored.changes)
    return {
      error: L(
        'Patientez une minute avant un nouvel envoi.',
        'Wait one minute before requesting another link.',
      ),
    };
  try {
    await sendPasswordReset(u.email, token, 'signature');
  } catch {
    db().prepare('DELETE FROM signature_resets WHERE digest=?').run(digest);
    return {
      error: L(
        'Envoi impossible. Vérifiez votre adresse avec les RH.',
        'Email delivery failed. Check your address with HR.',
      ),
    };
  }
  return { ok: true };
}

export async function resetSignaturePassword(token, password) {
  const { L } = await getL();
  const invalid = {
    error: L(
      'Lien invalide ou expiré. Demandez un nouveau lien.',
      'Invalid or expired link. Request a new link.',
    ),
  };
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) return invalid;
  if (typeof password !== 'string' || password.length < 4)
    return { error: L('4 caractères minimum.', 'At least 4 characters.') };
  return tx(d => {
    const row = d
      .prepare('DELETE FROM signature_resets WHERE digest=? AND issued>? RETURNING user_id,email')
      .get(sha256(token), Date.now() - 30 * 60000);
    if (!row) return invalid;
    const updated = d
      .prepare('UPDATE users SET sig_pw_hash=? WHERE id=? AND email=?')
      .run(hashPw(password), row.user_id, row.email);
    return updated.changes ? { ok: true } : invalid;
  });
}

// ---------- Modèles ----------
export async function loadExamples() {
  await requireProcessManager();
  for (const c of ['RH1', 'RH2', 'RH8', 'RH9', 'RH10']) createDraft(prepareDef(loadReference(c)));
  redirect('/templates');
}
// Suppression d'un modèle : brouillon (ou archivé) jamais utilisé → supprimé ; sinon → archivé
// (les dossiers existants gardent leur version figée, mais le modèle n'est plus proposé).
export async function deleteTemplate(formData) {
  await requireAdmin();
  const id = Number(formData.get('id'));
  const t = getTemplate(id);
  if (!t) return;
  const used = db().prepare('SELECT COUNT(*) AS n FROM dossiers WHERE template_id = ?').get(id).n;
  if (!used && t.status !== 'published') {
    tx(d => {
      d.prepare('DELETE FROM templates WHERE id = ?').run(id);
      d.prepare(
        'DELETE FROM word_sources WHERE id=? AND NOT EXISTS (SELECT 1 FROM templates WHERE source_id=?)',
      ).run(t.source_id, t.source_id);
    });
    removeTemplateBackup(t.backup_file); // sinon il serait réimporté au prochain démarrage
  } else {
    db().prepare("UPDATE templates SET status = 'archived' WHERE id = ?").run(id);
    backupTemplate(db(), id);
  }
  revalidatePath('/templates');
  if (formData.get('back')) redirect('/templates');
}
// Suppression d'un dossier brouillon (jamais soumis) par son demandeur ou un admin RH.
export async function deleteDossier(formData) {
  const u = await requireUser();
  const id = Number(formData.get('id'));
  const d = getDossier(id);
  if (
    !d ||
    d.status !== 'brouillon' ||
    d.frozen ||
    !(d.requester_id === u.id || u.role === 'admin')
  )
    return;
  if (db().prepare('SELECT 1 FROM steps WHERE dossier_id = ?').get(id)) return;
  tx(db_ => {
    for (const tbl of ['versions', 'events', 'dossiers'])
      db_
        .prepare(`DELETE FROM ${tbl} WHERE ${tbl === 'dossiers' ? 'id' : 'dossier_id'} = ?`)
        .run(id);
  });
  revalidatePath('/dossiers');
  redirect('/dossiers');
}
export async function createBlankTemplate() {
  await requireProcessManager();
  const { L } = await getL();
  const n =
    db().prepare("SELECT COUNT(DISTINCT code) AS n FROM templates WHERE code LIKE 'FORM%'").get()
      .n + 1;
  const def = {
    code: `FORM${n}`,
    title: L('Nouveau formulaire', 'New form'),
    source: L('Constructeur manuel', 'Manual builder'),
    sections: [{ id: 's1', title: L('Informations', 'Information'), fields: [] }],
    workflow: {
      validator: { role: 'DRH', certainty: 'explicite' },
      steps: [],
      orderCertainty: 'explicite',
      orderNote: null,
    },
    uncertainties: [],
  };
  const id = createDraft(prepareDef(def));
  redirect(`/templates/${id}`);
}
export async function saveTemplate(id, def) {
  await requireProcessManager();
  const t = getTemplate(id);
  if (!t) return { error: (await getL()).L('Modèle introuvable.', 'Template not found.') };
  if (t.status !== 'draft') {
    // Modifier un modèle publié crée un nouveau brouillon ; la version publiée reste utilisable.
    const newId = createDraft(def, t.source_id);
    return { ok: true, redirect: `/templates/${newId}` };
  }
  db().prepare('UPDATE templates SET def = ? WHERE id = ?').run(JSON.stringify(def), id);
  backupTemplate(db(), id);
  return { ok: true };
}
export async function publishTemplate(id, def) {
  await requireProcessManager();
  const { lang, L } = await getL();
  const template = getTemplate(id);
  if (!template || template.status !== 'draft')
    return { error: L('Créez un brouillon.', 'Create a draft first.') };
  const issues = publishBlockers(def, listUsers(), lang);
  if (issues.length) return { error: L('Publication impossible', 'Cannot publish'), issues };
  for (const contact of [
    def.workflow.validator,
    ...def.workflow.steps.filter(step => step.assignee === 'user'),
  ]) {
    const user = getUser(contact.userId);
    contact.contactName = contact.contactName?.trim() || user.name;
    contact.contactEmail = contact.contactEmail?.trim() || user.email;
  }
  tx(d => {
    d.prepare(
      "UPDATE templates SET status = 'archived' WHERE code = ? AND status = 'published'",
    ).run(def.code);
    d.prepare(
      "UPDATE templates SET code = ?, def = ?, status = 'published', published_at = ? WHERE id = ?",
    ).run(def.code, JSON.stringify(def), now(), id);
  });
  backupCode(db(), def.code); // nouvelle version publiée + anciennes archivées
  return { ok: true, redirect: '/templates' };
}

// ---------- Dossiers ----------
const canEdit = canEditDossier;

export async function saveDossier({ dossierId, templateId, data, assignees, submit }) {
  const u = await requireUser();
  let d = dossierId ? getDossier(dossierId) : null;
  const t = getTemplate(d ? d.template_id : templateId);
  const { lang, L } = await getL();
  if ((!d || submit) && !canCreateProcesses(u))
    return { error: L('Réservé aux RH et aux administrateurs.', 'HR and administrators only.') };
  if (!t || (!d && t.status !== 'published'))
    return { error: L('Modèle non publié.', 'Template not published.') };
  if (d && (!canView(d, u) || !canEdit(d, u)))
    return {
      error: L('Ce dossier ne peut plus être modifié.', 'This request can no longer be edited.'),
    };
  const errors = submit ? validate(t.def, data, lang) : validateAttachments(t.def, data, lang);
  if (submit) {
    const missing = t.def.workflow.steps.filter(
      (s, i) => s.assignee === 'choose' && !assignees?.[i],
    );
    if (missing.length)
      errors._assignees = L(
        `Désignez : ${missing.map(s => s.role).join(', ')}.`,
        `Assign: ${missing.map(s => s.role).join(', ')}.`,
      );
  }
  if (Object.keys(errors).length) return { errors };
  const ts = now();
  const id = tx(db_ => {
    let id = d?.id;
    if (!id) {
      id = db_
        .prepare(
          'INSERT INTO dossiers (template_id, requester_id, status, data, assignees, created_at, updated_at) VALUES (?,?,?,?,?,?,?)',
        )
        .run(t.id, u.id, 'brouillon', '{}', '{}', ts, ts).lastInsertRowid;
    }
    const version = (d?.version ?? 0) + 1;
    const json = JSON.stringify(data);
    db_
      .prepare(
        'UPDATE dossiers SET data = ?, assignees = ?, version = ?, updated_at = ?, status = ? WHERE id = ?',
      )
      .run(
        json,
        JSON.stringify(assignees || {}),
        version,
        ts,
        submit
          ? 'en_attente_validation'
          : ['validation_refusee', 'retour_rh'].includes(d?.status)
            ? d.status
            : 'brouillon',
        id,
      );
    db_
      .prepare(
        'INSERT INTO versions (dossier_id, version, data, hash, author_id, created_at) VALUES (?,?,?,?,?,?)',
      )
      .run(id, version, json, sha256(json), u.id, ts);
    return id;
  });
  if (!d)
    addEvent(
      id,
      'creation',
      u,
      bi(
        `Dossier créé à partir de ${t.code} — ${t.def.title} (v${t.version})`,
        `Request created from ${t.code} — ${t.def.title} (v${t.version})`,
      ),
    );
  addEvent(
    id,
    submit ? 'soumission' : 'brouillon',
    u,
    submit
      ? bi(
          `Version ${(d?.version ?? 0) + 1} soumise pour validation`,
          `Version ${(d?.version ?? 0) + 1} submitted for validation`,
        )
      : bi(
          `Brouillon enregistré (version ${(d?.version ?? 0) + 1})`,
          `Draft saved (version ${(d?.version ?? 0) + 1})`,
        ),
  );
  if (submit) {
    const val = getUser(t.def.workflow.validator.userId);
    await mail2(
      t.def.workflow.validator.contactEmail || val?.email,
      [`[Stelogy RH] Formulaire à valider : ${t.def.title}`, `Form to validate: ${t.def.title}`],
      [
        `Bonjour ${t.def.workflow.validator.contactName || val?.name || ''},\n\n${u.name} a soumis le formulaire « ${t.def.title} » (dossier n°${id}).\nIl attend votre validation avant le démarrage des signatures :\n${baseUrl()}/dossiers/${id}\n`,
        `Hello ${t.def.workflow.validator.contactName || val?.name || ''},\n\n${u.name} submitted the form “${t.def.title}” (request #${id}).\nIt awaits your validation before signatures start:\n${baseUrl()}/dossiers/${id}\n`,
      ],
    );
  }
  revalidatePath('/dossiers');
  return { ok: true, redirect: `/dossiers/${id}` };
}

async function inviteStep(stepId) {
  const st = db().prepare('SELECT * FROM steps WHERE id = ?').get(stepId);
  const user = getUser(st.user_id);
  const token = crypto.randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + 7 * 864e5).toISOString();
  db()
    .prepare(
      "UPDATE steps SET status = 'invited', token_hash = ?, token_expires = ?, invited_at = ? WHERE id = ?",
    )
    .run(sha256(token), expires, now(), stepId);
  const d = getDossier(st.dossier_id);
  const name = st.signer_name || user?.name || '—';
  const config = d.frozen.def.workflow.steps[st.ord - 1];
  const address = (config.assignee === 'user' && config.contactEmail) || user?.email;
  const firstTime = user && !getSetting('activated:' + user.id);
  const sent = await mail2(
    address,
    [
      `[Stelogy RH] Signature attendue : ${d.frozen.title}`,
      `Signature requested: ${d.frozen.title}`,
    ],
    [
      `Bonjour ${name},\n\nVotre signature est attendue en tant que « ${st.role} » sur le dossier n°${d.id} (${d.frozen.title}).\n` +
        `${firstTime ? 'Première connexion : ce lien vous invitera d’abord à activer votre compte Stelogy en choisissant votre mot de passe.\n' : ''}Ouvrez ce lien personnel pour consulter le document et choisir « Signer » ou « Refuser » :\n${baseUrl()}/sign/${token}\n\nCe lien expire le ${expires.slice(0, 10)}.`,
      `Hello ${name},\n\nYour signature is requested as “${st.role}” on request #${d.id} (${d.frozen.title}).\n` +
        `${firstTime ? 'First sign-in: this link will first ask you to activate your Stelogy account by choosing your password.\n' : ''}Open this personal link to view the document and choose “Sign” or “Refuse”:\n${baseUrl()}/sign/${token}\n\nThis link expires on ${expires.slice(0, 10)}.`,
    ],
  );
  if (sent) {
    addEvent(
      st.dossier_id,
      'invitation',
      null,
      bi(`${st.role} : invitation envoyée à ${name}`, `${st.role}: invitation sent to ${name}`),
    );
  } else {
    addEvent(
      st.dossier_id,
      'invitation_echec',
      null,
      bi(
        `${st.role} : échec de l’envoi à ${name}`,
        `${st.role}: failed to send invitation to ${name}`,
      ),
    );
  }
}

async function inviteNextStep(dossierId) {
  const d = getDossier(dossierId);
  const att = d.attempt || 1;
  if (
    db()
      .prepare("SELECT 1 FROM steps WHERE dossier_id = ? AND attempt = ? AND status = 'invited'")
      .get(dossierId, att)
  )
    return true;
  const next = db()
    .prepare(
      "SELECT id FROM steps WHERE dossier_id = ? AND attempt = ? AND status = 'waiting' ORDER BY COALESCE(level, ord), ord LIMIT 1",
    )
    .get(dossierId, att);
  if (!next) return false;
  await inviteStep(next.id);
  return true;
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
  // Refus de validation : motif obligatoire (comme pour les refus de signature).
  if (!approve && !reason.trim()) redirect(`/dossiers/${id}?motif=1`);
  if (!approve) {
    db()
      .prepare("UPDATE dossiers SET status = 'validation_refusee', updated_at = ? WHERE id = ?")
      .run(now(), id);
    addEvent(
      id,
      'validation_refusee',
      u,
      bi(
        `Validation refusée${reason ? ' : ' + reason : ''}`,
        `Validation refused${reason ? ': ' + reason : ''}`,
      ),
    );
    await mail2(
      requester.email,
      [`[Stelogy RH] Formulaire refusé : ${t.def.title}`, `Form rejected: ${t.def.title}`],
      [
        `Bonjour ${requester.name},\n\nVotre formulaire (dossier n°${id}) a été refusé par ${u.name}.\nMotif : ${reason || '—'}\nVous pouvez le corriger et le soumettre à nouveau : ${baseUrl()}/dossiers/${id}\n`,
        `Hello ${requester.name},\n\nYour form (request #${id}) was rejected by ${u.name}.\nReason: ${reason || '—'}\nYou can correct it and submit it again: ${baseUrl()}/dossiers/${id}\n`,
      ],
    );
  } else {
    // Gel : version lisible du contenu validé + empreinte, puis création des étapes de signature.
    const frozen = {
      code: t.code,
      templateVersion: t.version,
      title: t.def.title,
      def: t.def,
      data: d.data,
      dossierVersion: d.version,
      frozenAt: now(),
    };
    const json = JSON.stringify(frozen);
    tx(db_ => {
      db_
        .prepare(
          'UPDATE dossiers SET frozen = ?, frozen_hash = ?, status = ?, updated_at = ? WHERE id = ?',
        )
        .run(
          json,
          sha256(json),
          t.def.workflow.steps.length ? 'en_signature' : 'termine',
          now(),
          id,
        );
      t.def.workflow.steps.forEach((st, i) => {
        const userId =
          st.assignee === 'requester'
            ? d.requester_id
            : st.assignee === 'user'
              ? st.userId
              : Number(d.assignees[i]);
        db_
          .prepare(
            "INSERT INTO steps (dossier_id, ord, role, kind, user_id, signer_name, status, level, attempt) VALUES (?,?,?,?,?,?, 'waiting', ?, ?)",
          )
          .run(
            id,
            i + 1,
            st.role,
            st.kind,
            userId,
            (st.assignee === 'user' && st.contactName) || getUser(userId)?.name || null,
            stepLevel(st, i),
            d.attempt || 1,
          );
      });
    });
    addEvent(
      id,
      'validation',
      u,
      bi(
        `Formulaire validé ; version ${d.version} figée (empreinte ${sha256(json).slice(0, 12)}…)`,
        `Form approved; version ${d.version} frozen (fingerprint ${sha256(json).slice(0, 12)}…)`,
      ),
    );
    if (t.def.workflow.steps.length) await inviteNextStep(id);
    else
      addEvent(
        id,
        'termine',
        null,
        bi(
          'Aucune signature requise : dossier terminé',
          'No signature required: request completed',
        ),
      );
  }
  revalidatePath(`/dossiers/${id}`);
  if (!canView(getDossier(id), u)) redirect('/dossiers');
}

export async function decideStep({
  stepId,
  token,
  password,
  drawing,
  decision,
  decisionData,
  reason,
}) {
  const { L } = await getL();
  const st = db().prepare('SELECT * FROM steps WHERE id = ?').get(stepId);
  if (!st) return { error: L('Étape introuvable.', 'Step not found.') };
  if (token) {
    if (st.token_hash !== sha256(token))
      return { error: L('Lien invalide ou déjà utilisé.', 'Invalid or already used link.') };
    if (new Date(st.token_expires) < new Date())
      return { error: L('Lien expiré.', 'Link expired.') };
  } else {
    const u = await currentUser();
    if (!u || u.id !== st.user_id)
      return {
        error: L('Vous n’êtes pas le signataire attendu.', 'You are not the expected signer.'),
      };
  }
  if (st.status !== 'invited')
    return {
      error: L('Cette étape n’attend plus de décision.', 'This step no longer awaits a decision.'),
    };
  const user = getUser(st.user_id);
  const signer = { ...user, name: st.signer_name || user?.name };
  if (decision !== 'sign' && decision !== 'refuse')
    return { error: L('Décision inconnue.', 'Unknown decision.') };
  // Refus : commentaire obligatoire (règle fixée par Kate : protection contre les refus non motivés).
  if (decision === 'refuse' && !String(reason || '').trim())
    return {
      error: L(
        'Indiquez un commentaire expliquant le refus.',
        'Please add a comment explaining the refusal.',
      ),
    };
  // Un avis « Non » (champ oui/non de l'étape) ne peut pas être signé : seul le refus motivé est possible.
  if (decision === 'sign') {
    const d0 = getDossier(st.dossier_id);
    const fields = d0?.frozen?.def?.workflow?.steps?.[st.ord - 1]?.decisionFields || [];
    if (fields.some(f => f.type === 'yesno' && decisionData?.[f.id] === 'non'))
      return {
        error: L('Avis défavorable : utilisez « Refuser ».', 'Unfavourable opinion: use “Refuse”.'),
      };
  }
  if (decision === 'sign' && !token) {
    if (!signer.signature)
      return {
        error: L(
          'Créez d’abord votre signature (menu « Ma signature »).',
          'Create your signature first (“My signature” menu).',
        ),
      };
    if (!checkPw(password || '', signer.sig_pw_hash))
      return { error: L('Mot de passe de signature incorrect.', 'Incorrect signature password.') };
  }
  const image = token ? drawing : signer.signature;
  if (decision === 'sign' && !(await validSignature(image)))
    return { error: L('Dessinez une signature lisible.', 'Draw a visible signature.') };
  const d = getDossier(st.dossier_id);
  const ts = now();
  // Mise à jour conditionnelle : une double demande ne crée pas de double signature.
  const changed = db()
    .prepare(
      "UPDATE steps SET status = ?, decided_at = ?, signature = ?, decision = ?, reason = ?, token_hash = NULL WHERE id = ? AND status = 'invited' AND (? IS NULL OR (token_hash = ? AND token_expires > ?))",
    )
    .run(
      decision === 'sign' ? 'signed' : 'refused',
      ts,
      decision === 'sign' ? image : null,
      JSON.stringify(decisionData || {}),
      reason || null,
      stepId,
      token || null,
      token ? sha256(token) : null,
      ts,
    ).changes;
  if (changed !== 1)
    return { error: L('Décision déjà enregistrée.', 'Decision already recorded.') };
  if (token) setSetting('used:' + sha256(token), ts);
  const requester = getUser(d.requester_id);
  if (decision !== 'sign') {
    // Échec de la version figée : on l'archive avec le(s) motif(s) de refus, on révoque les liens
    // encore actifs et le dossier revient au RH en brouillon pour une nouvelle version.
    const att = d.attempt || 1;
    const refusals = db()
      .prepare(
        "SELECT s.role, s.reason, s.decided_at, s.signer_name AS name FROM steps s WHERE s.dossier_id = ? AND s.attempt = ? AND s.status = 'refused'",
      )
      .all(d.id, att)
      .map(r => ({ ...r }));
    const raw = db().prepare('SELECT frozen, frozen_hash FROM dossiers WHERE id = ?').get(d.id);
    tx(db_ => {
      db_
        .prepare(
          "UPDATE steps SET status = 'cancelled', token_hash = NULL WHERE dossier_id = ? AND attempt = ? AND status IN ('waiting','invited')",
        )
        .run(d.id, att);
      db_
        .prepare(
          'INSERT INTO attempts (dossier_id, attempt, version, frozen, frozen_hash, outcome, refusals, created_at) VALUES (?,?,?,?,?,?,?,?)',
        )
        .run(
          d.id,
          att,
          d.version,
          raw.frozen,
          raw.frozen_hash,
          'echec',
          JSON.stringify(refusals),
          ts,
        );
      db_
        .prepare(
          "UPDATE dossiers SET status = 'retour_rh', attempt = ?, frozen = NULL, frozen_hash = NULL, updated_at = ? WHERE id = ?",
        )
        .run(att + 1, ts, d.id);
    });
    addEvent(
      d.id,
      'refus',
      signer,
      bi(
        `Signature refusée (${st.role})${reason ? ' : ' + reason : ''}`,
        `Signature refused (${st.role})${reason ? ': ' + reason : ''}`,
      ),
    );
    addEvent(
      d.id,
      'echec',
      null,
      bi(
        `Version ${d.version} archivée comme échouée ; le dossier revient au RH en brouillon`,
        `Version ${d.version} archived as failed; the request is back to HR as a draft`,
      ),
    );
    const t = getTemplate(d.template_id);
    const hr = getUser(t.def.workflow.validator.userId);
    for (const who of [hr, requester].filter(
      (x, i, a) => x && a.findIndex(y => y?.id === x.id) === i,
    )) {
      await mail2(
        who.email,
        [
          `[Stelogy RH] Signature refusée : ${d.frozen.title}`,
          `Signature refused: ${d.frozen.title}`,
        ],
        [
          `Bonjour ${who.name},\n\n${signer.name} (${st.role}) a refusé de signer le dossier n°${d.id}.\nMotif : ${reason || '—'}\nLa version ${d.version} est archivée comme échouée et le dossier revient au RH en brouillon :\n${baseUrl()}/dossiers/${d.id}\n`,
          `Hello ${who.name},\n\n${signer.name} (${st.role}) refused to sign request #${d.id}.\nReason: ${reason || '—'}\nVersion ${d.version} is archived as failed and the request is back to HR as a draft:\n${baseUrl()}/dossiers/${d.id}\n`,
        ],
      );
    }
  } else {
    addEvent(d.id, 'signature', signer, bi(`Signé (${st.role})`, `Signed (${st.role})`));
    if (!(await inviteNextStep(d.id))) {
      db()
        .prepare("UPDATE dossiers SET status = 'termine', updated_at = ? WHERE id = ?")
        .run(ts, d.id);
      addEvent(
        d.id,
        'termine',
        null,
        bi('Toutes les signatures ont été recueillies', 'All signatures have been collected'),
      );
      // Personnes informées de la clôture : le demandeur et le gestionnaire RH (validateur du modèle).
      const hrUser = getUser(getTemplate(d.template_id).def.workflow.validator.userId);
      for (const who of [requester, hrUser].filter(
        (x, i, a) => x && a.findIndex(y => y?.id === x.id) === i,
      )) {
        await mail2(
          who.email,
          [`[Stelogy RH] Dossier signé : ${d.frozen.title}`, `Request signed: ${d.frozen.title}`],
          [
            `Bonjour ${who.name},\n\nLe dossier n°${d.id} est entièrement signé. PDF : ${baseUrl()}/dossiers/${d.id}/print\n`,
            `Hello ${who.name},\n\nRequest #${d.id} is fully signed. PDF: ${baseUrl()}/dossiers/${d.id}/print\n`,
          ],
        );
      }
    }
  }
  revalidatePath(`/dossiers/${d.id}`);
  return { ok: true };
}

export async function addComment(formData) {
  const u = await requireUser();
  const id = Number(formData.get('id'));
  const text = String(formData.get('text') || '').trim();
  if (text && canView(getDossier(id), u)) addEvent(id, 'commentaire', u, text);
  revalidatePath(`/dossiers/${id}`);
}

export async function cancelDossier(formData) {
  const u = await requireAdmin();
  const id = Number(formData.get('id'));
  db().prepare("UPDATE dossiers SET status = 'annule', updated_at = ? WHERE id = ?").run(now(), id);
  db()
    .prepare(
      "UPDATE steps SET status = 'cancelled', token_hash = NULL WHERE dossier_id = ? AND status IN ('waiting','invited')",
    )
    .run(id);
  addEvent(
    id,
    'annulation',
    u,
    bi('Dossier annulé ; liens actifs révoqués', 'Request cancelled; active links revoked'),
  );
  revalidatePath(`/dossiers/${id}`);
}

export async function resendInvite(formData) {
  await requireAdmin();
  const st = db()
    .prepare("SELECT * FROM steps WHERE id = ? AND status = 'invited'")
    .get(Number(formData.get('stepId')));
  if (st) await inviteStep(st.id);
  revalidatePath(`/dossiers/${st?.dossier_id}`);
}

// Lien de signature remis en main propre (QR code affiché à l'écran) : nouveau lien personnel,
// l'ancien lien (e-mail) est révoqué. Utile sans messagerie ou en démonstration.
export async function showSignLink(stepId) {
  await requireAdmin();
  const { L } = await getL();
  const st = db()
    .prepare("SELECT * FROM steps WHERE id = ? AND status = 'invited'")
    .get(Number(stepId));
  if (!st)
    return {
      error: L(
        'Cette étape n’attend plus de signature.',
        'This step no longer awaits a signature.',
      ),
    };
  const token = crypto.randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + 7 * 864e5).toISOString();
  db()
    .prepare('UPDATE steps SET token_hash = ?, token_expires = ?, invited_at = ? WHERE id = ?')
    .run(sha256(token), expires, now(), st.id);
  const name = st.signer_name || getUser(st.user_id)?.name || '—';
  addEvent(
    st.dossier_id,
    'invitation',
    await currentUser(),
    bi(
      `${st.role} : lien de signature remis à ${name} (QR code)`,
      `${st.role}: signing link handed to ${name} (QR code)`,
    ),
  );
  const url = `${baseUrl()}/sign/${token}`;
  const QRCode = (await import('qrcode')).default;
  const svg = await QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
  return { url, svg, name, role: st.role };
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
    apiKey: formData.get('clearKey')
      ? ''
      : key || (prev.provider === provider ? prev.apiKey : '') || '',
    fallback: formData.get('fallback') === 'on',
  };
  if (provider === 'ollama') {
    const { ollamaV1 } = await import('./llm');
    next.baseUrl = ollamaV1(next.baseUrl);
  }
  setSetting('llm', JSON.stringify(next));
  revalidatePath('/settings');
}

// Modèles installés dans Ollama (pour les suggestions de Paramètres).
export async function listOllamaModels(baseUrl) {
  await requireAdmin();
  const { ollamaModels } = await import('./llm');
  const { L } = await getL();
  try {
    return { models: await ollamaModels(baseUrl, L) };
  } catch (e) {
    return { error: String(e.message).slice(0, 300) };
  }
}

export async function testLlm() {
  await requireAdmin();
  const { getLlmConfig, testConnection } = await import('./llm');
  const { L } = await getL();
  try {
    return { ok: await testConnection(getLlmConfig(), L) };
  } catch (e) {
    return { error: String(e.message).slice(0, 300) };
  }
}
