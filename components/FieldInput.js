'use client';
export default function FieldInput({ f, value, onChange, disabled, lang = 'fr' }) {
  const L = (fr, en) => (lang === 'en' ? en : fr);
  const set = v => onChange(f.id, v);
  switch (f.type) {
    case 'textarea':
      return (
        <textarea
          name={f.id}
          disabled={disabled}
          value={value || ''}
          onChange={e => set(e.target.value)}
        />
      );
    case 'date':
      return (
        <input
          type="date"
          name={f.id}
          disabled={disabled}
          value={value || ''}
          onChange={e => set(e.target.value)}
        />
      );
    case 'number':
    case 'money':
      return (
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <input
            type="text"
            name={f.id}
            inputMode="decimal"
            disabled={disabled}
            value={value || ''}
            onChange={e => set(e.target.value)}
          />
          {f.type === 'money' && <span>€</span>}
        </div>
      );
    case 'yesno':
      return (
        <div className="opts" data-field={f.id}>
          {['oui', 'non'].map(o => (
            <label key={o}>
              <input
                type="radio"
                disabled={disabled}
                checked={value === o}
                onChange={() => set(o)}
              />
              {o === 'oui' ? L('Oui', 'Yes') : L('Non', 'No')}
            </label>
          ))}
        </div>
      );
    case 'checkbox':
      return (
        <label className="opts">
          <input
            type="checkbox"
            disabled={disabled}
            checked={!!value}
            onChange={e => set(e.target.checked)}
          />{' '}
          {L('Oui', 'Yes')}
        </label>
      );
    case 'choice':
      if (f.multiple) {
        const arr = value || [];
        return (
          <div className="opts">
            {f.options.map(o => (
              <label key={o}>
                <input
                  type="checkbox"
                  disabled={disabled}
                  checked={arr.includes(o)}
                  onChange={e => set(e.target.checked ? [...arr, o] : arr.filter(x => x !== o))}
                />
                {o}
              </label>
            ))}
          </div>
        );
      }
      return (
        <div className="opts" data-field={f.id}>
          {f.options.map(o => (
            <label key={o}>
              <input
                type="radio"
                disabled={disabled}
                checked={value === o}
                onChange={() => set(o)}
              />
              {o}
            </label>
          ))}
        </div>
      );
    case 'table': {
      const v = value || {};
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
                  <td key={c}>
                    <input
                      type="text"
                      disabled={disabled}
                      value={v[r]?.[c] || ''}
                      onChange={e => set({ ...v, [r]: { ...(v[r] || {}), [c]: e.target.value } })}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
    }
    case 'rating': {
      const v = value || {};
      return (
        <table className="t">
          <thead>
            <tr>
              <th></th>
              {f.scale.map(s => (
                <th key={s} style={{ fontSize: 12 }}>
                  {s}
                </th>
              ))}
              {f.withRemarks && <th>{L('Remarques', 'Remarks')}</th>}
            </tr>
          </thead>
          <tbody>
            {f.rows.map(r => (
              <tr key={r}>
                <td>{r}</td>
                {f.scale.map(s => (
                  <td key={s} style={{ textAlign: 'center' }}>
                    <input
                      type="radio"
                      disabled={disabled}
                      checked={v[r]?.score === s}
                      onChange={() => set({ ...v, [r]: { ...(v[r] || {}), score: s } })}
                    />
                  </td>
                ))}
                {f.withRemarks && (
                  <td>
                    <input
                      type="text"
                      disabled={disabled}
                      value={v[r]?.remark || ''}
                      onChange={e =>
                        set({ ...v, [r]: { ...(v[r] || {}), remark: e.target.value } })
                      }
                    />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      );
    }
    case 'file':
      return (
        <div>
          {value?.name && (
            <div className="small">
              📎 {value.name} ({Math.round(value.size / 1024)} {L('Ko', 'KB')})
            </div>
          )}
          {!disabled && (
            <input
              type="file"
              accept={f.accept}
              onChange={e => {
                const file = e.target.files[0];
                if (!file) return;
                if (file.size > 5 * 1024 * 1024) {
                  alert(L('5 Mo maximum', '5 MB maximum'));
                  return;
                }
                const r = new FileReader();
                r.onload = () =>
                  set({ name: file.name, size: file.size, type: file.type, dataUrl: r.result });
                r.readAsDataURL(file);
              }}
            />
          )}
        </div>
      );
    default:
      return (
        <input
          type="text"
          name={f.id}
          disabled={disabled}
          value={value || ''}
          onChange={e => set(e.target.value)}
        />
      );
  }
}
