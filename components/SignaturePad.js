'use client';
import SignaturePassword from './SignaturePassword';
import SignatureDrawing from './SignatureDrawing';
import { useState } from 'react';
import { saveSignature } from '@/lib/actions';

export default function SignaturePad({ current, lang = 'fr' }) {
  const L = (fr, en) => (lang === 'en' ? en : fr);
  const [image, setImage] = useState(null);
  const [revision, setRevision] = useState(0);
  const [pw, setPw] = useState('');
  const [msg, setMsg] = useState(null);
  const [saved, setSaved] = useState(current);
  async function save() {
    const dataUrl = image;
    const r = await saveSignature({ dataUrl, password: pw });
    if (r.error) setMsg({ error: r.error });
    else {
      setMsg({ ok: L('Signature enregistrée.', 'Signature saved.') });
      setSaved(dataUrl);
      setImage(null);
      setRevision(revision + 1);
      setPw('');
    }
  }
  return (
    <div className="card">
      {saved && (
        <>
          <h2>{L('Signature actuelle', 'Current signature')}</h2>
          <img
            className="sigimg"
            src={saved}
            alt={L('Votre signature enregistrée', 'Your saved signature')}
          />
        </>
      )}
      <h2 style={{ marginTop: 18 }}>
        {saved
          ? L('Remplacer ma signature', 'Replace my signature')
          : L('Dessiner ma signature', 'Draw my signature')}
      </h2>
      <SignatureDrawing key={revision} onChange={setImage} lang={lang} />
      <SignaturePassword
        lang={lang}
        label={
          saved
            ? L('Mot de passe de signature actuel', 'Current signature password')
            : L('Nouveau mot de passe de signature', 'New signature password')
        }
        value={pw}
        onChange={setPw}
        autoComplete={saved ? 'current-password' : 'new-password'}
        recover={!!saved}
      />
      {msg?.error && <div className="err">{msg.error}</div>}
      {msg?.ok && <p style={{ color: 'var(--success)' }}>{msg.ok}</p>}
      <div style={{ marginTop: 12 }}>
        <button className="btn" disabled={!image} onClick={save}>
          {L('Enregistrer', 'Save')}
        </button>
      </div>
    </div>
  );
}
