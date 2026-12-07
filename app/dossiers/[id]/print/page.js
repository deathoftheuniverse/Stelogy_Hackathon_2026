import { notFound } from 'next/navigation';
import { requireUser, getL } from '@/lib/session';
import { db, getDossier } from '@/lib/db';
import { canView } from '@/lib/queries';
import DataView from '@/components/DataView';
import PrintButton from '@/components/PrintButton';
import DocHead from '@/components/DocHead';

export default async function PrintPage({ params }) {
  const u = await requireUser();
  const { lang, L } = await getL();
  const { id } = await params;
  const d = getDossier(Number(id));
  if (!d || !canView(d, u) || d.status !== 'termine') notFound();
  const steps = db().prepare('SELECT s.* FROM steps s WHERE dossier_id = ? AND attempt = ? ORDER BY level, ord').all(d.id, d.attempt || 1);
  const labelOf = (k) => (d.frozen.def.workflow.steps.flatMap((x) => x.decisionFields || []).find((f) => f.id === k)?.label || k);
  return (
    <div style={{ maxWidth: 860 }}>
      <PrintButton lang={lang} />
      <div className="paper">
        <DocHead code={d.frozen.code} title={d.frozen.title} meta={<>{d.frozen.code} v{d.frozen.templateVersion} · {L('dossier', 'request')} n°{d.id} · version {d.frozen.dossierVersion} {L('figée le', 'frozen on')} {d.frozen.frozenAt.slice(0, 10)} · SHA-256 <code>{d.frozen_hash.slice(0, 16)}…</code></>} />
        <DataView lang={lang} def={d.frozen.def} data={d.frozen.data} />
        <div className="doc-sec">
          <div className="band">{L('Validation et signatures', 'Approval and signatures')}</div>
          <div className="sig-grid" style={{ border: 0 }}>
            {steps.map((s, i) => (
              <div key={s.id} className={`sig-cell sig-c${i % 5}`}>
                <b>{s.role}</b>
                <div style={{ textAlign: 'center' }}>{s.signer_name}</div>
                <div style={{ textAlign: 'center', margin: '8px 0' }}><span className={`badge b-${s.status === 'signed' ? 'success' : s.status === 'refused' ? 'error' : 'muted'}`}>{s.status === 'signed' ? L('✓ Signé', '✓ Signed') : s.status === 'refused' ? L('Refusé', 'Refused') : L('En attente', 'Waiting')}</span></div>
                <div className="small muted" style={{ textAlign: 'center' }}>{s.decided_at?.slice(0, 16).replace('T', ' ')}</div>
                {Object.entries(JSON.parse(s.decision || '{}')).map(([k, v]) => <div key={k} className="small" style={{ textAlign: 'center' }}>{labelOf(k)} : {v === true || v === 'oui' ? L('oui', 'yes') : v === false || v === 'non' ? L('non', 'no') : String(v)}</div>)}
              </div>
            ))}
          </div>
        </div>
        <p className="small muted" style={{ marginTop: 10 }}>{L('Empreinte SHA-256 de la version figée', 'SHA-256 fingerprint of the frozen version')} : <code style={{ wordBreak: 'break-all' }}>{d.frozen_hash}</code></p>
      </div>
    </div>
  );
}
