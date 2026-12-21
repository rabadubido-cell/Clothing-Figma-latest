import { ChevronDown } from 'lucide-react'

export function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-slate-400">{label}</dt>
      <dd className="mt-1 font-medium text-slate-800">{value}</dd>
    </div>
  )
}

export function SelectField({ label, options }: { label: string; options: string[] }) {
  return (
    <label>
      <span className="form-label">{label}</span>
      <span className="relative block">
        <select className="field appearance-none pr-9">
          {options.map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
          size={15}
        />
      </span>
    </label>
  )
}

export function TextField({ label, defaultValue }: { label: string; defaultValue: string }) {
  const id = `field-${label.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-')}`
  return (
    <label htmlFor={id}>
      <span className="form-label">{label}</span>
      <input className="field" defaultValue={defaultValue} id={id} />
    </label>
  )
}

export function NumberField({
  label,
  value,
  onChange,
  readOnly,
}: {
  label: string
  value: number
  onChange: (value: number) => void
  readOnly?: boolean
}) {
  return (
    <label className="flex items-center gap-4">
      <span className="flex-1 text-sm font-medium text-slate-700">{label}</span>
      <span className="relative w-36">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">¤</span>
        <input
          className="compact-field w-full pl-7 text-right tabular"
          inputMode="decimal"
          onChange={(event) => onChange(Number(event.target.value))}
          readOnly={readOnly}
          value={value}
        />
      </span>
    </label>
  )
}
