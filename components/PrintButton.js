'use client';
export default function PrintButton() {
  return <button className="btn noprint" style={{ float: 'right' }} onClick={() => window.print()}>⇩ Enregistrer en PDF</button>;
}
