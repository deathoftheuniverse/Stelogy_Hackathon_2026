import Link from 'next/link';

// Page affichée quand le dossier existe mais n'est pas (ou plus) visible pour l'utilisateur connecté.
export default function NoAccess({ lang = 'fr', signed }) {
  const L = (fr, en) => (lang === 'en' ? en : fr);
  return (
    <div className="card" style={{ maxWidth: 640 }}>
      <h2>{L('Accès non autorisé', 'Access not allowed')}</h2>
      <p>
        {signed
          ? L(
              'Votre décision sur ce dossier a bien été enregistrée. Il n’est plus affiché pour vous : seuls le demandeur et la personne dont la décision est attendue y ont accès.',
              'Your decision on this request has been recorded. It is no longer shown to you: only the requester and the person whose decision is awaited can access it.',
            )
          : L(
              'Ce dossier n’est visible que par son demandeur et par la personne dont la décision est attendue.',
              'This request is only visible to its requester and to the person whose decision is awaited.',
            )}
      </p>
      <Link className="btn" href="/dossiers">
        {L('Retour aux dossiers', 'Back to requests')}
      </Link>
    </div>
  );
}
