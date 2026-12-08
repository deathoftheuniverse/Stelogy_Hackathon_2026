import Link from 'next/link';
import { canCreateProcesses, requireUser, getT } from '@/lib/session';
import { visibleDossiers, matchesDocumentFilter, signedDocuments } from '@/lib/queries';
import { StatusBadge } from '@/components/Badge';

export default async function Dossiers({ searchParams }) {
  const u = await requireUser();
  const { lang, t } = await getT();
  const L = (fr, en) => (lang === 'en' ? en : fr);
  const selected = (await searchParams)?.filter;
  const filter = ['pending', 'approved', 'signed'].includes(selected) ? selected : 'all';
  const ds =
    filter === 'signed'
      ? signedDocuments(u)
      : visibleDossiers(u).filter(d => matchesDocumentFilter(d, filter));
  return (
    <>
      <div className="crumb">Workspace / {t('documents')}</div>
      <h1>{t('documents')}</h1>
      {canCreateProcesses(u) && (
        <p className="sub" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <Link className="btn" href="/dossiers/new">
            + {t('newDossier')}
          </Link>
          <Link className="btn ghost" href="/candidatures">
            {L('Candidatures reçues', 'Received applications')}
          </Link>
        </p>
      )}
      <nav className="tabs" aria-label={L('Filtrer les documents', 'Filter documents')}>
        {Object.entries({
          all: L('Tous les documents', 'All documents'),
          pending: L('En attente', 'Pending'),
          approved: L('Approuvés', 'Approved'),
          signed: L('Signés par moi', 'Signed by me'),
        }).map(([key, label]) => (
          <Link
            key={key}
            href={`/dossiers?filter=${key}`}
            aria-current={filter === key ? 'page' : undefined}
            className={`btn ${filter === key ? '' : 'ghost'}`}
          >
            {label}
          </Link>
        ))}
      </nav>
      {ds.length === 0 && <p className="muted">{t('none')}</p>}
      {ds.map(d => (
        <Link
          key={`${d.id}-${d.attempt}`}
          href={
            filter === 'signed' && d.attempt !== d.current_attempt
              ? `/dossiers/${d.id}/attempts/${d.attempt}`
              : `/dossiers/${d.id}`
          }
          className="row"
        >
          <span>
            <b>n°{d.id}</b> — {d.title ?? d.tdef?.title}{' '}
            <span className="muted small">
              ({d.code} — v{d.tversion}) · {d.requester} ·{' '}
              {filter === 'signed'
                ? L('Signé le', 'Signed on') + ' ' + d.signed_at.slice(0, 10)
                : d.updated_at.slice(0, 10)}
            </span>
          </span>
          <StatusBadge status={d.status} lang={lang} />
        </Link>
      ))}
    </>
  );
}
