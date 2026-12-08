'use client';
import { useEffect, useRef } from 'react';

export default function PrintButton({ lang = 'fr' }) {
  const button = useRef(null);

  useEffect(() => {
    const sheet = button.current.parentElement.querySelector('.paper');
    // A4 with 10 mm margins. Reserve a little height for print rounding.
    const pixelsPerMm = 96 / 25.4;
    const width = 190 * pixelsPerMm;
    const height = 274 * pixelsPerMm;
    function fit() {
      sheet.classList.add('print-layout');
      sheet.style.zoom = '1';
      function fits(scale) {
        sheet.style.width = width / scale + 'px';
        return sheet.scrollHeight * scale <= height && sheet.scrollWidth * scale <= width + 1;
      }
      let scale = 1;
      if (!fits(scale)) {
        let high = 1;
        let low = Math.min(1, height / sheet.scrollHeight, width / sheet.scrollWidth) * 0.98;
        while (!fits(low)) low /= 2;
        for (let i = 0; i < 10; i++) {
          const mid = (low + high) / 2;
          if (fits(mid)) low = mid;
          else high = mid;
        }
        scale = low * 0.99;
      }
      sheet.style.width = width / scale + 'px';
      sheet.style.zoom = String(scale);
    }
    function restore() {
      sheet.classList.remove('print-layout');
      sheet.style.removeProperty('width');
      sheet.style.removeProperty('zoom');
    }
    window.addEventListener('beforeprint', fit);
    window.addEventListener('afterprint', restore);
    return () => {
      window.removeEventListener('beforeprint', fit);
      window.removeEventListener('afterprint', restore);
      restore();
    };
  }, []);

  async function print() {
    const images = button.current.parentElement.querySelectorAll('.paper img');
    await Promise.allSettled([document.fonts.ready, ...Array.from(images, img => img.decode())]);
    window.print();
  }
  return (
    <button ref={button} className="btn noprint" style={{ float: 'right' }} onClick={print}>
      ⇩ {lang === 'en' ? 'Save as PDF' : 'Enregistrer en PDF'}
    </button>
  );
}
