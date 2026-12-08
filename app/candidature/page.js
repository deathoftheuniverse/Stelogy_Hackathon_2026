import { redirect } from 'next/navigation';
import { getL } from '@/lib/session';
import { submitCandidate } from '@/lib/candidates';

export const metadata = { title: 'Stelogy — Candidature', robots: { index: false, follow: false } };

async function sendApplication(form) {
  'use server';
  const result = submitCandidate(form);
  redirect('/candidature?result=' + result);
}

export default async function CandidatePage({ searchParams }) {
  const { L } = await getL();
  const { result } = await searchParams;
  return (
    <div style={{ maxWidth: 620, width: '100%', margin: '20px auto' }}>
      <div className="logo">
        S<span>t</span>elogy
      </div>
      <h1>{L('Rejoignez-nous', 'Join us')}</h1>
      <p className="sub">
        {L('Envoyez votre candidature à notre équipe RH.', 'Send your application to our HR team.')}
      </p>
      {result === 'sent' ? (
        <section className="card" role="status">
          <h2>{L('Candidature enregistrée', 'Application recorded')}</h2>
          <p>
            {L(
              'Merci pour votre candidature. Notre équipe RH pourra la consulter.',
              'Thank you for applying. Our HR team can review your application.',
            )}
          </p>
          <a className="btn ghost" href="/candidature">
            {L('Nouvelle candidature', 'New application')}
          </a>
        </section>
      ) : (
        <form action={sendApplication} className="card">
          {result === 'invalid' && (
            <p className="error-box" role="alert">
              {L('Vérifiez les champs et réessayez.', 'Check the fields and try again.')}
            </p>
          )}
          {result === 'limited' && (
            <p className="error-box" role="alert">
              {L('Trop de demandes. Réessayez plus tard.', 'Too many requests. Try again later.')}
            </p>
          )}
          <label className="f">
            {L('Nom et prénom', 'Full name')} *
            <input name="name" type="text" required maxLength={120} autoComplete="name" />
          </label>
          <label className="f">
            {L('Adresse e-mail', 'Email address')} *
            <input name="email" type="email" required maxLength={254} autoComplete="email" />
          </label>
          <label className="f">
            {L('Téléphone (facultatif)', 'Phone (optional)')}
            <input name="phone" type="text" inputMode="tel" maxLength={40} autoComplete="tel" />
          </label>
          <label className="f">
            {L('Poste recherché', 'Desired position')} *
            <input name="position" type="text" required maxLength={150} />
          </label>
          <label className="f">
            {L('Expérience et motivation', 'Experience and motivation')} *
            <textarea name="experience" required maxLength={3000} rows={6} />
          </label>
          <div hidden aria-hidden="true">
            <label>
              Website
              <input name="website" type="text" tabIndex={-1} autoComplete="off" />
            </label>
          </div>
          <p className="muted small">
            {L(
              'Les informations saisies sont destinées aux RH pour examiner votre candidature. Ne transmettez pas de données sensibles ni de documents d’identité.',
              'Your information is intended for HR to review your application. Do not include sensitive data or identity documents.',
            )}
          </p>
          <label style={{ display: 'flex', gap: 8, alignItems: 'start', margin: '16px 0' }}>
            <input type="checkbox" name="notice" value="yes" required />
            {L('J’ai lu ces informations.', 'I have read this information.')}
          </label>
          <button className="btn" type="submit">
            {L('Envoyer ma candidature', 'Submit application')}
          </button>
        </form>
      )}
    </div>
  );
}
