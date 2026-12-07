import { notFound } from 'next/navigation';
import { requireUser, getL } from '@/lib/session';
import { db, getDossier } from '@/lib/db';
import { canView } from '@/lib/queries';
import DataView from '@/components/DataView';
import PrintButton from '@/components/PrintButton';

export default async function PrintPage({ params }) {
  const u = await requireUser();
  const { lang, L } = await getL();
  const { id } = await params;
  const d = getDossier(Number(id));
  if (!d || !canView(d, u) || d.status !== 'termine') notFound();
  const steps = db().prepare('SELECT s.*, u.name AS uname FROM steps s LEFT JOIN users u ON u.id = s.user_id WHERE dossier_id = ? AND attempt = ? ORDER BY level, ord').all(d.id, d.attempt || 1);
  return (
    <div className="card" style={{ maxWidth: 820 }}>
      <PrintButton lang={lang} />
      <h1>{d.frozen.title}</h1>
      <p className="small muted">Stelogy · {d.frozen.code} v{d.frozen.templateVersion} · {L('dossier', 'request')} n°{d.id} · version {d.frozen.dossierVersion} {L('figée le', 'frozen on')} {d.frozen.frozenAt.slice(0, 10)}<br />{L('Empreinte', 'Fingerprint')} SHA-256 : <code>{d.frozen_hash}</code></p>
      <DataView lang={lang} def={d.frozen.def} data={d.frozen.data} />
      <h3>{L('Signatures', 'Signatures')}</h3>
      <table className="t"><tbody>
        {steps.map((s) => (
          <tr key={s.id}><td><b>{s.role}</b><br />{s.uname}</td><td>{s.decided_at?.slice(0, 16).replace('T', ' ')}</td>
            <td>{s.signature && <img src={s.signature} style={{ height: 50 }} alt="" />}</td>
            <td className="small">{Object.entries(JSON.parse(s.decision || '{}')).map(([k, v]) => `${k} : ${v === true ? L('oui', 'yes') : v === 'oui' ? L('oui', 'yes') : v === 'non' ? L('non', 'no') : v}`).join(', ')}</td></tr>
        ))}
      </tbody></table>
    </div>
  );
}
