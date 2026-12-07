import { STATUS } from '@/lib/formlogic';
export function StatusBadge({ status, lang = 'fr' }) {
  const s = STATUS[status] || { fr: status, en: status, tone: 'muted' };
  return <span className={`badge b-${s.tone}`}>{s[lang]}</span>;
}
const CERT = { explicite: ['Explicite', 'success'], deduit: ['Déduit', 'info'], incertain: ['Incertain', 'warning'] };
export function CertBadge({ c, title }) {
  const [l, tone] = CERT[c] || [c, 'muted'];
  return <span className={`badge b-${tone}`} title={title || ''}>{l}</span>;
}
