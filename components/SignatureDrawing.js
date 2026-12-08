'use client';
import { useEffect, useRef } from 'react';

export default function SignatureDrawing({ onChange, lang }) {
  const ref = useRef();
  const drawing = useRef(false);
  useEffect(() => {
    const c = ref.current.getContext('2d');
    c.lineWidth = 2.5;
    c.lineCap = 'round';
    c.strokeStyle = '#282933';
  }, []);
  const pos = e => {
    const r = ref.current.getBoundingClientRect();
    return [
      ((e.clientX - r.left) * ref.current.width) / r.width,
      ((e.clientY - r.top) * ref.current.height) / r.height,
    ];
  };
  const down = e => {
    drawing.current = true;
    const c = ref.current.getContext('2d');
    c.beginPath();
    c.moveTo(...pos(e));
  };
  const move = e => {
    if (!drawing.current) return;
    const c = ref.current.getContext('2d');
    c.lineTo(...pos(e));
    c.stroke();
  };
  const up = () => {
    if (drawing.current) onChange(ref.current.toDataURL('image/png'));
    drawing.current = false;
  };
  const clear = () => {
    ref.current.getContext('2d').clearRect(0, 0, 500, 180);
    onChange(null);
  };
  return (
    <>
      <canvas
        ref={ref}
        className="pad"
        width={500}
        height={180}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerLeave={up}
      />
      <div>
        <button type="button" className="btn ghost small" onClick={clear}>
          {lang === 'en' ? 'Clear' : 'Effacer'}
        </button>
      </div>
    </>
  );
}
