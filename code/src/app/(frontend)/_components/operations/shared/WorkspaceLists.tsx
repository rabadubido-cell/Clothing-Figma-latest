import { type ReactNode } from 'react'
import { Empty, SectionHeading } from '../WorkspacePrimitives'

export function DataList({
  title,
  subtitle,
  rows,
  empty,
}: {
  title: string
  subtitle: string
  rows: Array<{ title: string; detail: string; end?: string; node?: React.ReactNode }>
  empty: string
}) {
  return (
    <section className="surface">
      <SectionHeading subtitle={subtitle} title={title} />
      {rows.length ? (
        <div className="divide-y divide-slate-100 px-5">
          {rows.map((row) => (
            <div className="flex items-center gap-4 py-4" key={`${row.title}-${row.detail}`}>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{row.title}</p>
                <p className="mt-1 truncate text-xs text-slate-500">{row.detail}</p>
              </div>
              {row.node ?? <strong className="tabular">{row.end}</strong>}
            </div>
          ))}
        </div>
      ) : (
        <Empty title={empty} body="New activity will appear here." />
      )}
    </section>
  )
}

export function FilterControl({ children }: { children: React.ReactNode }) {
  return <button className="filter-control">{children}</button>
}

export function Segmented({
  options,
  value,
  onChange,
}: {
  options: string[]
  value: string
  onChange: (value: string) => void
}) {
  return (
    <div className="segmented" role="tablist">
      {options.map((option) => (
        <button
          aria-selected={option === value}
          className={option === value ? 'segmented-active' : ''}
          key={option}
          onClick={() => onChange(option)}
          role="tab"
        >
          {option}
        </button>
      ))}
    </div>
  )
}

export function Toolbar({ children }: { children: React.ReactNode }) {
  return <div className="toolbar">{children}</div>
}
