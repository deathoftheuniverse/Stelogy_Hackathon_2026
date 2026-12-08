import Link from 'next/link';
import { requireProcessManager, getL } from '@/lib/session';
import { listCandidates } from '@/lib/candidates';

export default async function CandidateInbox() {
  const user = await requireProcessManager();
  const { lang, L } = await getL();
  const candidates = listCandidates(user);
  return (
    <>
      <div className="crumb">Workspace / {L('Candidatures', 'Applications')}</div>
      <h1>{L('Candidatures reçues', 'Received applications')}</h1>
      <p className="sub">
        {L(
          'Les 200 dernières candidatures externes, indépendantes des dossiers internes.',
          'The latest 200 external applications, separate from internal requests.',
        )}
      </p>
      <p style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        <Link className="btn ghost" href="/dossiers">
          {L('Retour aux documents', 'Back to documents')}
        </Link>
        <a className="btn" href="/candidature" target="_blank" rel="noopener noreferrer">
          {L('Ouvrir le formulaire candidat', 'Open candidate form')}
        </a>
      </p>
      {!candidates.length && (
        <p className="muted">{L('Aucune candidature reçue.', 'No applications received.')}</p>
      )}
      {candidates.map(candidate => (
        <article className="card" key={candidate.id} style={{ overflowWrap: 'anywhere' }}>
          <h2>{candidate.position}</h2>
          <p>
            <b>{candidate.name}</b> ·{' '}
            <span className="muted">
              {new Date(candidate.created_at).toLocaleString(lang === 'en' ? 'en-GB' : 'fr-FR', {
                timeZone: 'Europe/Paris',
              })}
            </span>
          </p>
          <p>
            {L('E-mail', 'Email')} : {candidate.email}
            <br />
            {L('Téléphone', 'Phone')} : {candidate.phone || '—'}
          </p>
          <h3>{L('Expérience et motivation', 'Experience and motivation')}</h3>
          <p style={{ whiteSpace: 'pre-wrap' }}>{candidate.experience}</p>
        </article>
      ))}
    </>
  );
}
