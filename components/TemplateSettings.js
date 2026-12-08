export function ConditionEditor({ condition, fields, onChange, L }) {
  const trigger = fields.find(f => f.id === condition?.field);
  const choices =
    trigger?.type === 'choice'
      ? trigger.options
      : trigger?.type === 'yesno'
        ? ['oui', 'non']
        : trigger?.type === 'checkbox'
          ? [true, false]
          : null;
  return (
    <div className="small">
      <label>
        {L('Afficher si', 'Show when')}
        <select
          value={condition?.field || ''}
          onChange={e => onChange(e.target.value ? { field: e.target.value, in: [] } : undefined)}
        >
          <option value="">{L('Toujours visible', 'Always visible')}</option>
          {fields.map(f => (
            <option key={f.id} value={f.id}>
              {f.label}
            </option>
          ))}
        </select>
      </label>
      {condition &&
        (choices ? (
          choices.map(value => (
            <label key={String(value)}>
              <input
                type="checkbox"
                checked={condition.in.includes(value)}
                onChange={e =>
                  onChange({
                    ...condition,
                    in: e.target.checked
                      ? [...condition.in, value]
                      : condition.in.filter(v => v !== value),
                  })
                }
              />
              {String(value)}
            </label>
          ))
        ) : (
          <label>
            {L('Valeurs (séparées par des virgules)', 'Values (comma-separated)')}
            <input
              key={condition.field}
              defaultValue={condition.in.join(', ')}
              onChange={e =>
                onChange({
                  ...condition,
                  in: e.target.value
                    .split(',')
                    .map(v => v.trim())
                    .filter(Boolean),
                })
              }
            />
          </label>
        ))}
    </div>
  );
}

export function ContactEditor({ contact, users, onChange, L }) {
  const user = users.find(u => u.id === contact.userId);
  if (!user) return null;
  return (
    <div className="small">
      <label>
        {L('Nom dans ce modèle', 'Name in this template')}
        <input
          value={contact.contactName ?? user.name}
          onChange={e => onChange('contactName', e.target.value)}
        />
      </label>
      <label>
        {L('E-mail dans ce modèle', 'Email in this template')}
        <input
          type="email"
          value={contact.contactEmail ?? user.email ?? ''}
          onChange={e => onChange('contactEmail', e.target.value)}
        />
      </label>
    </div>
  );
}
