import { AlertTriangle, CheckCircle2, PackageOpen, XCircle } from 'lucide-react'
import type { ReactNode } from 'react'

export const formatDate = (value: string | null) =>
  value
    ? new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(
        new Date(value),
      )
    : 'Not set'

export const human = (value: string) =>
  value.replaceAll('-', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())

export function Status({ value }: { value: string }) {
  const key = value.toLowerCase()
  const tone =
    key.includes('not connected') || key.includes('not-connected')
      ? 'status-neutral'
      : key.includes('received') ||
          key.includes('connected') ||
          key.includes('complete') ||
          key === 'active' ||
          key === 'approved' ||
          key === 'healthy' ||
          key === 'success'
        ? 'status-green'
        : key.includes('pending') ||
            key.includes('syncing') ||
            key.includes('transit') ||
            key.includes('ready') ||
            key.includes('attention') ||
            key.includes('low')
          ? 'status-amber'
          : key.includes('error') ||
              key.includes('mismatch') ||
              key.includes('cancel') ||
              key.includes('rejected') ||
              key.includes('broken') ||
              key.includes('suspended') ||
              key.includes('short')
            ? 'status-red'
            : 'status-neutral'
  return (
    <span className={`status ${tone}`}>
      {tone === 'status-green' && <CheckCircle2 aria-hidden="true" size={11} />}
      {tone === 'status-amber' && <AlertTriangle aria-hidden="true" size={11} />}
      {tone === 'status-red' && <XCircle aria-hidden="true" size={11} />}
      {human(value)}
    </span>
  )
}

export function Empty({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="empty-state">
      <PackageOpen aria-hidden="true" size={24} />
      <p className="mt-3 font-semibold text-slate-900">{title}</p>
      <p className="mt-1 max-w-sm text-sm leading-6 text-slate-500">{body}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function SectionHeading({
  title,
  subtitle,
  action,
}: {
  title: string
  subtitle: string
  action?: ReactNode
}) {
  return (
    <div className="section-heading">
      <div>
        <h2>{title}</h2>
        <p>{subtitle}</p>
      </div>
      {action}
    </div>
  )
}

export function Table({
  columns,
  rows,
  empty,
}: {
  columns: string[]
  rows: ReactNode[][]
  empty?: ReactNode
}) {
  if (!rows.length && empty) return empty
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column}>{column}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIndex) => (
            <tr key={rowIndex}>
              {row.map((cell, cellIndex) => (
                <td key={cellIndex}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
