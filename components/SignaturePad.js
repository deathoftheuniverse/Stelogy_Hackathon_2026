'use client';
import SignaturePassword from './SignaturePassword';
import { useEffect, useRef, useState } from 'react';
import { saveSignature } from '@/lib/actions';

export default function SignaturePad({ current, lang = 'fr' }) {
  const L = (fr, en) => (lang === 'en' ? en : fr);
  const ref = useRef();
  const drawing = useRef(false);
  const [dirty, setDirty] = useState(false);
  const [pw, setPw] = useState('');
  const [msg, setMsg] = useState(null);
  const [saved, setSaved] = useState(current);
  useEffect(() => { const c = ref.current.getContext('2d'); c.lineWidth = 2.5; c.lineCap = 'round'; c.strokeStyle = '#282933'; }, []);
  const pos = (e) => { const r = ref.current.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const down = (e) => { drawing.current = true; const c = ref.current.getContext('2d'); c.beginPath(); c.moveTo(...pos(e)); };
  const move = (e) => { if (!drawing.current) return; const c = ref.current.getContext('2d'); c.lineTo(...pos(e)); c.stroke(); setDirty(true); };
  const up = () => { drawing.current = false; };
  const clear = () => { ref.current.getContext('2d').clearRect(0, 0, 500, 180); setDirty(false); };
  async function save() {
    const dataUrl = ref.current.toDataURL('image/png');
    const r = await saveSignature({ dataUrl, password: pw });
    if (r.error) setMsg({ error: r.error }); else { setMsg({ ok: L('Signature enregistrée.', 'Signature saved.') }); setSaved(dataUrl); clear(); setPw(''); }
  }
  return (
    <div className="card">
      {saved && <>
        <h2>{L('Signature actuelle', 'Current signature')}</h2>
        <img className="sigimg" src={saved} alt={L('Votre signature enregistrée', 'Your saved signature')} />
      </>}
      <h2 style={{ marginTop: 18 }}>{saved ? L('Remplacer ma signature', 'Replace my signature') : L('Dessiner ma signature', 'Draw my signature')}</h2>
      <canvas ref={ref} className="pad" width={500} height={180} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerLeave={up} />
      <div><button className="btn ghost small" onClick={clear}>{L('Effacer', 'Clear')}</button></div>
      <SignaturePassword lang={lang} label={saved ? L('Mot de passe de signature actuel', 'Current signature password') : L('Nouveau mot de passe de signature', 'New signature password')} value={pw} onChange={setPw} autoComplete={saved ? 'current-password' : 'new-password'} recover={!!saved} />
      {msg?.error && <div className="err">{msg.error}</div>}
      {msg?.ok && <p style={{ color: 'var(--success)' }}>{msg.ok}</p>}
      <div style={{ marginTop: 12 }}><button className="btn" disabled={!dirty} onClick={save}>{L('Enregistrer', 'Save')}</button></div>
    </div>
  );
}
