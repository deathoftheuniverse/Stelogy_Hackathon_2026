import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser, getT } from '@/lib/session';
import { db, getDossier, getTemplate, getUser, listUsers, verifyEvents, sha256 } from '@/lib/db';
import { canView } from '@/lib/queries';
import { validateDossier, addComment, cancelDossier, resendInvite } from '@/lib/actions';
import { StatusBadge } from '@/components/Badge';
import DataView from '@/components/DataView';
import DocHead from '@/components/DocHead';
import FormFiller from '@/components/FormFiller';
import SignBox from '@/components/SignBox';
import { show } from '@/lib/i18n';
import { stepLevel, canEditDossier } from '@/lib/formlogic';

const STEP = { waiting: [['En attente', 'Waiting'], 'muted'], invited: [['Invité', 'Invited'], 'warning'], signed: [['Signé', 'Signed'], 'success'], refused: [['Refusé', 'Refused'], 'error'], cancelled: [['Annulé', 'Cancelled'], 'muted'] };

export default async function DossierPage({ params }) {
  const u = await requireUser();
  const { lang, t } = await getT();
  const L = (fr, en) => (lang === 'en' ? en : fr);
  const { id } = await params;
  const d = getDossier(Number(id));
  if (!d || !canView(d, u)) notFound();
  const tpl = getTemplate(d.template_id);
  const def = d.frozen?.def || tpl.def;
  const data = d.frozen?.data || d.data;
  const steps = db().prepare('SELECT s.*, u.name AS uname FROM steps s LEFT JOIN users u ON u.id = s.user_id WHERE dossier_id = ? AND attempt = ? ORDER BY level, ord').all(d.id, d.attempt || 1);
  const attempts = db().prepare('SELECT * FROM attempts WHERE dossier_id = ? ORDER BY attempt DESC').all(d.id).map((a) => ({ ...a, refusals: JSON.parse(a.refusals || '[]'), frozen: a.frozen ? JSON.parse(a.frozen) : null,
    steps: db().prepare('SELECT s.*, u.name AS uname FROM steps s LEFT JOIN users u ON u.id = s.user_id WHERE dossier_id = ? AND attempt = ? ORDER BY level, ord').all(d.id, a.attempt) }));
  const events = db().prepare('SELECT * FROM events WHERE dossier_id = ? ORDER BY id').all(d.id);
  const versions = db().prepare('SELECT version, hash, created_at FROM versions WHERE dossier_id = ? ORDER BY version DESC').all(d.id);
  const chainOk = verifyEvents(d.id);
  const frozenRaw = db().prepare('SELECT frozen, frozen_hash FROM dossiers WHERE id = ?').get(d.id);
  const frozenOk = !frozenRaw.frozen || sha256(frozenRaw.frozen) === frozenRaw.frozen_hash;
  const validator = getUser(tpl.def.workflow.validator.userId);
  const editable = canEditDossier(d, u);
  const lastFail = attempts[0];
  const myStep = steps.find((s) => s.status === 'invited' && s.user_id === u.id);
  const users = listUsers().map(({ id, name, email, title }) => ({ id, name, email, title }));

  return (
    <>
      <div className="crumb">Workspace / {t('documents')} / n°{d.id}</div>
      <h1>{def.title} <StatusBadge status={d.status} lang={lang} /></h1>
      <p className="sub">{tpl.code} v{tpl.version} · {t('requester')} : {getUser(d.requester_id).name} · {L('version du dossier', 'request version')} : {d.version}
        {d.frozen && <> · {L('figé le', 'frozen on')} {d.frozen.frozenAt.slice(0, 16).replace('T', ' ')} · {L('empreinte', 'fingerprint')} <code>{d.frozen_hash.slice(0, 16)}…</code></>}</p>

      <div className="two">
        <div>
          {d.status === 'en_attente_validation' && validator?.id === u.id && (
            <form action={validateDossier} className="card" style={{ borderColor: 'var(--primary)', borderWidth: 2 }}>
              <h2>{L('Validation du formulaire', 'Form validation')}</h2>
              <p className="small muted">{L('Aucune demande de signature n’est envoyée avant votre validation.', 'No signature request is sent before your approval.')}</p>
              <input type="hidden" name="id" value={d.id} />
              <input type="text" name="reason" placeholder={L('Motif (en cas de refus)', 'Reason (if rejecting)')} />
              <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                <button className="btn ok" name="decision" value="approve">✓ {t('approve')}</button>
                <button className="btn danger" name="decision" value="reject">✕ {t('reject')}</button>
              </div>
            </form>
          )}
          {myStep && <SignBox lang={lang} step={{ ...myStep }} def={tpl.def} hasSignature={!!u.signature} />}
          {editable ? (
            <>
              {d.status === 'retour_rh' && lastFail && <div className="error-box"><b>{L(`La version ${lastFail.version} a été refusée et archivée.`, `Version ${lastFail.version} was refused and archived.`)}</b>
                {lastFail.refusals.map((r, i) => <div key={i}>✕ {r.role} — {r.name} : « {r.reason || '—'} »</div>)}
                <div className="small" style={{ marginTop: 4 }}>{L('Modifiez le brouillon puis soumettez une nouvelle version : le circuit de signature repartira de zéro.', 'Edit the draft then submit a new version: the signature workflow will start again from scratch.')}</div></div>}
              {d.status === 'validation_refusee' && <div className="error-box">{L('La validation a été refusée. Corrigez puis soumettez à nouveau (nouvelle version).', 'Validation was refused. Correct the form and submit it again (new version).')}</div>}
              {d.origin && <OriginNotice o={d.origin} L={L} users={users} />}
              <FormFiller lang={lang} flags={Object.fromEntries((d.origin?.report || []).map((r) => [r.id, r]))} def={tpl.def} dossierId={d.id} initial={d.data} initialAssignees={d.assignees} users={users} labels={{ saveDraft: t('saveDraft'), submit: t('submit') }} />
            </>
          ) : (
            <div className="paper">
              <DocHead code={def.code} title={def.title} />
              {d.frozen && <p className="small muted" style={{ marginTop: 0 }}>🔒 {L('Version figée : les signataires ne peuvent que consulter, signer ou refuser.', 'Frozen version: signers can only view, sign or refuse.')}</p>}
              <DataView lang={lang} def={def} data={data} />
              {d.status === 'termine' && <Link className="btn dark noprint" href={`/dossiers/${d.id}/print`}>⇩ {t('pdf')}</Link>}
            </div>
          )}
        </div>

        <div>
          <div className="card">
            <h2>{t('circuit')}</h2>
            <div className="row" style={{ marginBottom: 6 }}><span>0. Validation — {validator?.name || '?'}</span>
              <span className={`badge b-${d.frozen ? 'success' : d.status === 'validation_refusee' ? 'error' : 'muted'}`}>{d.frozen ? L('Validé', 'Approved') : d.status === 'validation_refusee' ? L('Refusé', 'Refused') : L('En attente', 'Waiting')}</span></div>
            {(() => {
              const list = steps.length ? steps : tpl.def.workflow.steps.map((s, i) => ({ ord: i + 1, level: stepLevel(s, i), role: s.role, status: 'waiting', uname: s.assignee === 'requester' ? L('demandeur', 'requester') : s.userId ? users.find((x) => x.id === s.userId)?.name : users.find((x) => x.id === Number(d.assignees[i]))?.name }))
                .sort((a, b) => a.level - b.level || a.ord - b.ord);
              const levels = [...new Set(list.map((s) => s.level ?? s.ord))];
              return levels.map((lv, li) => {
                const grp = list.filter((s) => (s.level ?? s.ord) === lv);
                return (
                  <div key={lv} style={{ marginBottom: 6 }}>
                    <div className="small muted" style={{ margin: '8px 0 4px' }}>{L('Niveau', 'Level')} {li + 1}{grp.length > 1 ? ` · ${L('en parallèle', 'in parallel')}` : ''}</div>
                    {grp.map((s) => (
                      <div key={s.ord} className="row" style={{ marginBottom: 6, ...(grp.length > 1 ? { borderLeft: '3px solid var(--primary)' } : {}) }}>
                        <span>{s.role} — {s.uname || '?'}{s.decided_at && <div className="small muted">{s.decided_at.slice(0, 16).replace('T', ' ')}</div>}
                          {s.signature && <div><img className="sigimg" src={s.signature} alt="signature" /></div>}</span>
                        <span style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                          <span className={`badge b-${STEP[s.status][1]}`}>{STEP[s.status][0][lang === 'en' ? 1 : 0]}</span>
                          {u.role === 'admin' && s.status === 'invited' && s.id && <form action={resendInvite}><input type="hidden" name="stepId" value={s.id} /><button className="btn ghost small" title={L('Renvoyer l’invitation', 'Resend the invitation')}>↻</button></form>}
                        </span>
                      </div>
                    ))}
                  </div>
                );
              });
            })()}
            {u.role === 'admin' && !['termine', 'annule', 'signature_refusee'].includes(d.status) && (
              <form action={cancelDossier}><input type="hidden" name="id" value={d.id} /><button className="btn ghost small">{L('Annuler le dossier', 'Cancel the request')}</button></form>)}
          </div>

          <div className="card">
            <h2>{t('history')}</h2>
            <p className="small" style={{ marginTop: 0, color: chainOk && frozenOk ? 'var(--success)' : 'var(--error)' }}>{chainOk && frozenOk ? `✓ ${t('integrityOk')}` : `⚠ ${t('integrityKo')}`}</p>
            <form action={addComment} style={{ marginBottom: 14 }}>
              <input type="hidden" name="id" value={d.id} />
              <textarea name="text" placeholder={t('addComment')} style={{ minHeight: 50 }} />
              <button className="btn" style={{ marginTop: 6 }}>{t('comment')}</button>
            </form>
            <div className="tl">
              {[...events].reverse().map((e) => (
                <div key={e.id} className="ev">
                  <div className="small muted">{e.created_at.slice(0, 16).replace('T', ' ')} · {e.actor_label === 'Système' ? L('Système', 'System') : e.actor_label}</div>
                  <div>{e.type === 'commentaire' ? <>💬 {e.message}</> : <b>{show(e.message, lang)}</b>}</div>
                </div>
              ))}
            </div>
          </div>

          {attempts.length > 0 && (
            <div className="card">
              <h2>{L('Versions refusées', 'Refused versions')}</h2>
              {attempts.map((a) => (
                <div key={a.id} className="row" style={{ display: 'block', borderColor: 'var(--err-line)' }}>
                  <div><b>v{a.version}</b> · {L('échouée le', 'failed on')} {a.created_at.slice(0, 16).replace('T', ' ')} <span className="badge b-error">{L('Échec', 'Failed')}</span></div>
                  {a.refusals.map((r, i) => <div key={i} className="small" style={{ marginTop: 4 }}>✕ <b>{r.role}</b> — {r.name} : « {r.reason || '—'} »</div>)}
                  <div className="small muted" style={{ marginTop: 4 }}>{L('Déjà signé', 'Already signed')} : {a.steps.filter((s) => s.status === 'signed').map((s) => s.role).join(', ') || '—'}{a.frozen_hash && <> · <code>{a.frozen_hash.slice(0, 12)}</code></>}</div>
                </div>
              ))}
            </div>
          )}

          <div className="card">
            <h2>{t('versions')}</h2>
            {versions.map((v) => <div key={v.version} className="small" style={{ marginBottom: 4 }}>v{v.version} · {v.created_at.slice(0, 16).replace('T', ' ')} · <code>{v.hash.slice(0, 12)}</code></div>)}
          </div>
        </div>
      </div>
    </>
  );
}

function OriginNotice({ o, L }) {
  const c = (st) => o.report.filter((r) => r.status === st);
  const check = c('check');
  return (
    <div className="notice">
      <b>{o.mode === 'word' ? L(`Pré-rempli depuis « ${o.filename} »`, `Pre-filled from “${o.filename}”`) : L(`Pré-rempli par l’IA (${o.model})`, `Pre-filled by AI (${o.model})`)}</b>
      {' — '}{c('ok').length} {L('rubriques reprises', 'fields copied')}, {check.length} {L('à vérifier', 'to check')}, {c('missing').length} {L('vides', 'empty')}.
      {check.length > 0 && <ul style={{ margin: '6px 0 0' }}>{check.map((r) => <li key={r.id}>{r.label}{r.note ? ` : ${r.note}` : ''}</li>)}</ul>}
      {o.signers?.length > 0 && <div style={{ marginTop: 6 }}>{L('Signataires indiqués dans le Word', 'Signers named in the Word file')} : {o.signers.map((s, i) => (
        <span key={i}>{i > 0 && ' · '}{s.role} — {s.name} {s.userId ? <span className="badge b-success">{L('trouvé dans l’annuaire', 'found in directory')}</span> : <span className="badge b-warning">{L('absent de l’annuaire : à désigner', 'not in directory: assign')}</span>}</span>))}</div>}
      {o.decisionFields?.length > 0 && <div className="small muted" style={{ marginTop: 6 }}>{L('Les décisions des signataires', 'Signers’ decisions')} ({o.decisionFields.join(', ')}) {L('ne sont pas reprises : elles seront saisies au moment de la signature.', 'are not imported: they are entered at signing time.')}</div>}
      <div className="small" style={{ marginTop: 6 }}>{L('Relisez, complétez puis soumettez : rien n’est envoyé avant votre soumission.', 'Review, complete, then submit: nothing is sent before you submit.')}</div>
    </div>
  );
}
