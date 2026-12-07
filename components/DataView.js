import { matches } from '@/lib/formlogic';
function fmt(f, v) {
  if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) return <span className="muted">—</span>;
  if (f.type === 'yesno') return v === 'oui' ? 'Oui' : 'Non';
  if (f.type === 'checkbox') return v ? 'Oui' : 'Non';
  if (Array.isArray(v)) return v.join(', ');
  if (f.type === 'money') return `${v} €`;
  if (f.type === 'file') return v.dataUrl ? <a href={v.dataUrl} download={v.name}>📎 {v.name}</a> : v.name;
  if (f.type === 'table') return (
    <table className="t"><thead><tr><th></th>{f.columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
      <tbody>{f.rows.map((r) => <tr key={r}><td>{r}</td>{f.columns.map((c) => <td key={c}>{v[r]?.[c] || ''}</td>)}</tr>)}</tbody></table>);
  if (f.type === 'rating') return (
    <table className="t"><tbody>{f.rows.map((r) => <tr key={r}><td>{r}</td><td>{v[r]?.score || '—'}</td>{f.withRemarks && <td>{v[r]?.remark || ''}</td>}</tr>)}</tbody></table>);
  return String(v);
}
export default function DataView({ def, data }) {
  return def.sections.filter((s) => matches(s.showIf, data)).map((s) => (
    <div key={s.id} style={{ marginBottom: 14 }}>
      <h3>{s.title}</h3>
      <table className="t"><tbody>
        {s.fields.filter((f) => matches(f.showIf, data)).map((f) => (
          <tr key={f.id}><td style={{ width: '38%', fontWeight: 600 }}>{f.label}</td><td>{fmt(f, data[f.id])}</td></tr>
        ))}
      </tbody></table>
    </div>
  ));
}
