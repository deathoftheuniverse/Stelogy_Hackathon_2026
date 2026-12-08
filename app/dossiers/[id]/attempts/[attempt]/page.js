import { notFound } from 'next/navigation';
import { requireUser, getL } from '@/lib/session';
import { db } from '@/lib/db';
import DataView from '@/components/DataView';
import DocHead from '@/components/DocHead';

export default async function SignedAttempt({ params }) {
  const user = await requireUser();
  const { id, attempt } = await params;
  const row = db()
    .prepare(
      `SELECT a.frozen, MAX(s.decided_at) AS signed_at FROM attempts a
    JOIN steps s ON s.dossier_id = a.dossier_id AND s.attempt = a.attempt
    WHERE a.dossier_id = ? AND a.attempt = ? AND s.user_id = ? AND s.status = 'signed'
    GROUP BY a.id`,
    )
    .get(Number(id), Number(attempt), user.id);
  if (!row?.frozen) notFound();
  const frozen = JSON.parse(row.frozen);
  const { lang, L } = await getL();
  return (
    <div className="paper">
      <DocHead
        code={frozen.code}
        title={frozen.title}
        meta={L('Version archivée', 'Archived version') + ' ' + frozen.dossierVersion}
      />
      <p>
        {L('Signé le', 'Signed on')} {row.signed_at.slice(0, 10)}
      </p>
      <DataView lang={lang} def={frozen.def} data={frozen.data} />
    </div>
  );
}
