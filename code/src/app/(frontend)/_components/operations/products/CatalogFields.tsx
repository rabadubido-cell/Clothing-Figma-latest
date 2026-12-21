export function CatalogField({
  label,
  name,
  type = 'text',
  ...inputProps
}: {
  label: string
  name: string
  type?: string
} & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label>
      <span className="form-label">{label}</span>
      <input className="field" name={name} type={type} {...inputProps} />
    </label>
  )
}

export function CatalogSelect({
  includeBlank,
  label,
  name,
  options,
}: {
  includeBlank?: string
  label: string
  name: string
  options: Array<{ label: string; value: string }>
}) {
  return (
    <label>
      <span className="form-label">{label}</span>
      <select className="field" name={name} required={!includeBlank}>
        {includeBlank && <option value="">{includeBlank}</option>}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  )
}
