'use client';
export default function PrintButton({ lang = 'fr' }) {
  return <button className="btn noprint" style={{ float: 'right' }} onClick={() => window.print()}>⇩ {lang === 'en' ? 'Save as PDF' : 'Enregistrer en PDF'}</button>;
}
