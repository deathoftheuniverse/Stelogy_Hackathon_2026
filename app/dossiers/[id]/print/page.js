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
  const steps = db()
    .prepare('SELECT s.* FROM steps s WHERE dossier_id = ? AND attempt = ? ORDER BY level, ord')
    .all(d.id, d.attempt || 1);
  // Contenu du document : langue du formulaire ; seuls les boutons suivent la langue de l'interface.
  const D = (fr, en) => ((d.frozen.def.lang || 'fr') === 'en' ? en : fr);
  const labelOf = k =>
    d.frozen.def.workflow.steps.flatMap(x => x.decisionFields || []).find(f => f.id === k)?.label ||
    k;
  return (
    <div className="signed-form" style={{ maxWidth: 860 }}>
      <PrintButton lang={lang} />
      <div className="paper">
        <DocHead
          code={d.frozen.code}
          title={d.frozen.title}
          meta={
            <>
              {d.frozen.code} v{d.frozen.templateVersion} · {D('dossier', 'request')} n°{d.id} ·
              version {d.frozen.dossierVersion} {D('figée le', 'frozen on')}{' '}
              {d.frozen.frozenAt.slice(0, 10).split('-').reverse().join('/')}
            </>
          }
        />
        <DataView def={d.frozen.def} data={d.frozen.data} />
        <div className="doc-sec">
          <div className="band">{D('Validation et signatures', 'Approval and signatures')}</div>
          <div className="sig-grid" style={{ border: 0 }}>
            {steps.map((s, i) => (
              <div key={s.id} className={`sig-cell sig-c${i % 5}`}>
                <b>{s.role}</b>
                <div style={{ textAlign: 'center' }}>{s.signer_name}</div>
                {s.status === 'signed' &&
                  (s.signature ? (
                    <img
                      src={s.signature}
                      alt={D('Signature de', 'Signature of') + ' ' + s.signer_name}
                    />
                  ) : (
                    <div style={{ textAlign: 'center', margin: '8px 0' }}>
                      {D('Signé sans dessin', 'Signed without a drawing')}
                    </div>
                  ))}
                <div className="small muted" style={{ textAlign: 'center' }}>
                  {s.decided_at &&
                    `${s.decided_at.slice(0, 10).split('-').reverse().join('/')} ${s.decided_at.slice(11, 16)}`}
                </div>
                {Object.entries(JSON.parse(s.decision || '{}')).map(([k, v]) => (
                  <div key={k} className="small" style={{ textAlign: 'center' }}>
                    {labelOf(k)} :{' '}
                    {v === true || v === 'oui'
                      ? D('oui', 'yes')
                      : v === false || v === 'non'
                        ? D('non', 'no')
                        : String(v)}
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
        <p className="muted" style={{ marginTop: 14, fontSize: 9, textAlign: 'right' }}>
          {D('Contrôle d’intégrité', 'Integrity check')} :{' '}
          <code style={{ fontSize: 9 }}>{d.frozen_hash}</code>
        </p>
      </div>
    </div>
  );
}
