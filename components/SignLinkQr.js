'use client';
import { useState } from 'react';
import { showSignLink } from '@/lib/actions';

// Bouton « QR » : crée un nouveau lien personnel de signature et l'affiche en grand (à scanner au téléphone).
export default function SignLinkQr({ stepId, lang = 'fr' }) {
  const L = (fr, en) => (lang === 'en' ? en : fr);
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  async function open() {
    if (
      !confirm(
        L(
          'Créer un nouveau lien de signature à afficher en QR code ? Le lien envoyé par e-mail ne fonctionnera plus.',
          'Create a new signing link shown as a QR code? The link sent by e-mail will stop working.',
        ),
      )
    )
      return;
    setBusy(true);
    try {
      setRes(await showSignLink(stepId));
    } catch {
      setRes({ error: L('Impossible de créer le lien.', 'Unable to create the link.') });
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        type="button"
        className="btn ghost small"
        disabled={busy}
        onClick={open}
        title={L('Lien de signature en QR code', 'Signing link as a QR code')}
      >
        QR
      </button>
      {res && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setRes(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,.6)',
            zIndex: 50,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <div
            className="card"
            onClick={e => e.stopPropagation()}
            style={{ maxWidth: 520, width: '100%', textAlign: 'center' }}
          >
            {res.error ? (
              <div className="error-box">{res.error}</div>
            ) : (
              <>
                <h2 style={{ marginTop: 0 }}>{L('Scannez pour signer', 'Scan to sign')}</h2>
                <p className="small">
                  {res.role} — <b>{res.name}</b>
                </p>
                <div
                  style={{
                    background: '#fff',
                    padding: 12,
                    borderRadius: 12,
                    width: 'min(380px, 80vw)',
                    margin: '0 auto',
                  }}
                  dangerouslySetInnerHTML={{ __html: res.svg }}
                />
                <p className="small muted" style={{ wordBreak: 'break-all', marginTop: 10 }}>
                  {res.url}
                </p>
                {res.url.startsWith('http://localhost') && (
                  <div className="notice small">
                    {L(
                      'Adresse locale : lancez le tunnel (scripts/tunnel.ps1) pour un téléphone.',
                      'Local address: start the tunnel (scripts/tunnel.ps1) for a phone.',
                    )}
                  </div>
                )}
              </>
            )}
            <button
              type="button"
              className="btn"
              style={{ marginTop: 12 }}
              onClick={() => setRes(null)}
            >
              {L('Fermer', 'Close')}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
