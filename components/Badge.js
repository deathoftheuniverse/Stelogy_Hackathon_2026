import { STATUS } from '@/lib/formlogic';
export function StatusBadge({ status, lang = 'fr' }) {
  const s = STATUS[status] || { fr: status, en: status, tone: 'muted' };
  return <span className={`badge b-${s.tone}`}>{s[lang]}</span>;
}
const CERT = {
  explicite: [['Explicite', 'Explicit'], 'success'],
  deduit: [['Déduit', 'Inferred'], 'info'],
  incertain: [['Incertain', 'Uncertain'], 'warning'],
};
export function CertBadge({ c, title, lang = 'fr' }) {
  const [l, tone] = CERT[c] || [[c, c], 'muted'];
  return (
    <span className={`badge b-${tone}`} title={title || ''}>
      {l[lang === 'en' ? 1 : 0]}
    </span>
  );
}
