import { matches } from '@/lib/formlogic';
function fmt(f, v, L) {
  if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length))
    return <span className="muted">—</span>;
  if (f.type === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return v.split('-').reverse().join('/');
  if (f.type === 'yesno') return v === 'oui' ? L('Oui', 'Yes') : L('Non', 'No');
  if (f.type === 'checkbox') return v ? L('Oui', 'Yes') : L('Non', 'No');
  if (Array.isArray(v)) return v.join(', ');
  if (f.type === 'money') return `${v} €`;
  if (f.type === 'file')
    return v.dataUrl ? (
      <a href={v.dataUrl} download={v.name}>
        📎 {v.name}
      </a>
    ) : (
      v.name
    );
  if (f.type === 'table')
    return (
      <table className="t">
        <thead>
          <tr>
            <th></th>
            {f.columns.map(c => (
              <th key={c}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {f.rows.map(r => (
            <tr key={r}>
              <td>{r}</td>
              {f.columns.map(c => (
                <td key={c}>{v[r]?.[c] || ''}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    );
  if (f.type === 'rating')
    return (
      <table className="t">
        <tbody>
          {f.rows.map(r => (
            <tr key={r}>
              <td>{r}</td>
              <td>{v[r]?.score || '—'}</td>
              {f.withRemarks && <td>{v[r]?.remark || ''}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    );
  return String(v);
}
// Le contenu du document est toujours rendu dans la langue du formulaire (def.lang, français par défaut),
// indépendamment de la langue de l'interface.
export default function DataView({ def, data }) {
  const L = (fr, en) => ((def.lang || 'fr') === 'en' ? en : fr);
  const mentions = def.legal?.mentions || [];
  return (
    <>
      {def.sections
        .filter(s => matches(s.showIf, data))
        .map(s => (
          <div key={s.id} className="doc-sec">
            <div className="band">{s.title}</div>
            {s.fields
              .filter(f => matches(f.showIf, data))
              .map(f => (
                <div
                  key={f.id}
                  className={`doc-row${['table', 'rating'].includes(f.type) ? ' wide' : ''}`}
                >
                  <div className="doc-lab">{f.label}</div>
                  <div className="doc-val filled">{fmt(f, data[f.id], L)}</div>
                </div>
              ))}
          </div>
        ))}
      {mentions.length > 0 && (
        <div className="doc-sec">
          <div className="band">{L('Mentions', 'Notices')}</div>
          <div style={{ padding: '6px 10px', fontSize: 11 }}>
            {mentions.map((m, i) => (
              <p key={i} style={{ margin: '0 0 4px' }}>
                {m}
              </p>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
