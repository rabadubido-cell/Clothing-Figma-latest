import { type ReactNode } from 'react'
import { formatDate } from '../WorkspacePrimitives'
import { getWorkspaceTitle } from './workspace-labels'
import { useWorkspace } from './WorkspaceContext'

export function WorkspaceHeading({ action }: { action?: ReactNode }) {
  const { location, readOnly, role, section } = useWorkspace()
  const pageTitle = getWorkspaceTitle(section, role)
  return (
    <header className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div>
        <div className="flex items-center gap-2 text-xs font-medium text-teal-700">
          <span>{formatDate(new Date().toISOString())}</span>
          <span aria-hidden="true" className="text-slate-300">
            /
          </span>
          <span>{location}</span>
        </div>
        <h1 className="mt-2 text-balance text-[30px] font-semibold leading-tight tracking-[-0.035em] text-slate-950 sm:text-[34px]">
          {pageTitle?.[0] ?? 'Operations'}
        </h1>
        <p className="mt-2 max-w-2xl text-pretty text-sm leading-6 text-slate-500">
          {pageTitle?.[1]}
        </p>
        {readOnly && (
          <span className="mt-3 inline-flex rounded-full bg-slate-200 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-600">
            View only
          </span>
        )}
      </div>
      {action}
    </header>
  )
}
