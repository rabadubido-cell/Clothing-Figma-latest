'use client'

import { usePathname } from 'next/navigation'

const tableSections: Record<string, { rows: number; columns: 4 | 5 }> = {
  products: { rows: 8, columns: 5 },
  inventory: { rows: 9, columns: 5 },
  'sales-returns': { rows: 7, columns: 5 },
  suppliers: { rows: 6, columns: 4 },
  'purchase-orders': { rows: 7, columns: 5 },
  planning: { rows: 6, columns: 4 },
  reports: { rows: 5, columns: 4 },
  users: { rows: 6, columns: 4 },
  'materials-production': { rows: 6, columns: 4 },
  warehouses: { rows: 6, columns: 4 },
}

function TableSkeleton({ rows, columns }: { rows: number; columns: 4 | 5 }) {
  const cols = columns === 4 ? 'grid-cols-4' : 'grid-cols-5'
  return (
    <section aria-hidden="true" className="surface">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div className="skeleton-block h-9 w-48" />
        <div className="skeleton-block h-9 w-36" />
      </div>
      <div className="px-5 pb-5">
        <div className={`grid ${cols} gap-4 border-b border-[color:var(--ops-border)] pb-3`}>
          {Array.from({ length: columns }).map((_, index) => (
            <div className="skeleton-block h-3 w-3/4" key={index} />
          ))}
        </div>
        <div className="mt-3">
          {Array.from({ length: rows }).map((_, row) => (
            <div
              className={`grid ${cols} items-center gap-4 border-t border-[color:var(--ops-border)] py-4`}
              key={row}
            >
              {Array.from({ length: columns }).map((_, column) => (
                <div
                  className={`skeleton-block h-4 ${column === 0 ? 'w-full' : 'w-2/3'}`}
                  key={column}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function DashboardSkeleton() {
  return (
    <div aria-hidden="true" className="space-y-6">
      <section className="kpi-band">
        {Array.from({ length: 6 }).map((_, index) => (
          <div className="metric" key={index}>
            <div className="skeleton-block skeleton-on-band h-3 w-24" />
            <div className="skeleton-block skeleton-on-band mt-4 h-8 w-20" />
            <div className="skeleton-block skeleton-on-band mt-3 h-3 w-28" />
          </div>
        ))}
      </section>
      <div className="grid gap-6 xl:grid-cols-[1.42fr_.58fr]">
        <section className="surface">
          <div className="flex items-start justify-between gap-4 px-5 pt-5">
            <div className="space-y-2">
              <div className="skeleton-block h-5 w-40" />
              <div className="skeleton-block h-3 w-56 max-w-full" />
            </div>
            <div className="skeleton-block h-4 w-24" />
          </div>
          <div className="grid gap-6 px-5 py-5 md:grid-cols-[1.5fr_.75fr]">
            <div className="skeleton-block h-64 w-full" />
            <div className="space-y-4 self-center">
              {Array.from({ length: 3 }).map((_, index) => (
                <div className="flex items-center gap-3" key={index}>
                  <div className="skeleton-block size-3 rounded-full" />
                  <div className="skeleton-block h-3 flex-1" />
                </div>
              ))}
              <div className="skeleton-block h-16 w-full" />
            </div>
          </div>
        </section>
        <section className="surface">
          <div className="space-y-2 px-5 pt-5">
            <div className="skeleton-block h-5 w-32" />
            <div className="skeleton-block h-3 w-48" />
          </div>
          <div className="space-y-5 px-5 py-5">
            <div className="skeleton-block mx-auto size-40 rounded-full" />
            {Array.from({ length: 4 }).map((_, index) => (
              <div className="flex items-center gap-3" key={index}>
                <div className="skeleton-block size-2.5 rounded-full" />
                <div className="skeleton-block h-3 flex-1" />
              </div>
            ))}
          </div>
        </section>
      </div>
      <TableSkeleton columns={5} rows={6} />
    </div>
  )
}

function CardsSkeleton() {
  return (
    <div aria-hidden="true" className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: 6 }).map((_, index) => (
        <section className="surface p-5" key={index}>
          <div className="skeleton-block size-10 rounded-lg" />
          <div className="skeleton-block mt-4 h-5 w-32" />
          <div className="skeleton-block mt-3 h-3 w-full" />
          <div className="skeleton-block mt-2 h-3 w-2/3" />
          <div className="skeleton-block mt-5 h-9 w-28" />
        </section>
      ))}
    </div>
  )
}

function ScanSkeleton() {
  return (
    <section aria-hidden="true" className="surface mx-auto max-w-2xl p-6">
      <div className="skeleton-block h-5 w-40" />
      <div className="skeleton-block mt-3 h-3 w-2/3" />
      <div className="skeleton-block mt-6 aspect-square w-full max-w-sm" />
      <div className="skeleton-block mt-6 h-11 w-full" />
    </section>
  )
}

export function AdminSkeleton({ theme: serverTheme }: { theme: 'dark' | 'light' }) {
  const pathname = usePathname()
  const section = pathname.split('/').filter(Boolean).at(-1) ?? 'dashboard'
  let theme = serverTheme
  if (typeof document !== 'undefined') {
    const stored = document.cookie
      .split('; ')
      .find((item) => item.startsWith('threadline-theme='))
      ?.split('=')[1]
    if (stored === 'dark' || stored === 'light') theme = stored
  }
  const table = tableSections[section]
  return (
    <div aria-busy="true" className="operations-shell min-h-screen" data-theme={theme}>
      <span className="sr-only" role="status">
        Loading {section}…
      </span>
      <aside aria-hidden="true" className="sidebar -translate-x-full xl:translate-x-0">
        <div className="flex h-18 items-center gap-3 px-5">
          <div className="skeleton-block size-9 rounded-[11px]" />
          <div className="space-y-2">
            <div className="skeleton-block h-4 w-24" />
            <div className="skeleton-block h-2.5 w-20" />
          </div>
        </div>
        <div className="mt-3 space-y-2 px-3 pb-4">
          {Array.from({ length: 10 }).map((_, index) => (
            <div className="flex min-h-10 items-center gap-3 rounded-lg px-3" key={index}>
              <div className="skeleton-block size-4" />
              <div className="skeleton-block h-3 flex-1" />
            </div>
          ))}
        </div>
      </aside>
      <div className="xl:pl-[252px]">
        <header className="topbar">
          <div aria-hidden="true" className="skeleton-block hidden h-10 w-full max-w-md sm:block" />
          <div aria-hidden="true" className="ml-auto flex items-center gap-2">
            <div className="skeleton-block size-10 rounded-lg" />
            <div className="skeleton-block size-10 rounded-lg" />
            <div className="skeleton-block size-9 rounded-full" />
          </div>
        </header>
        <main className="mx-auto max-w-[1580px] px-4 py-6 sm:px-7 lg:px-9 lg:py-8">
          <header aria-hidden="true" className="mb-7 space-y-3">
            <div className="skeleton-block h-3 w-24" />
            <div className="skeleton-block h-9 w-72 max-w-full" />
            <div className="skeleton-block h-4 w-full max-w-2xl" />
          </header>
          {section === 'dashboard' ? (
            <DashboardSkeleton />
          ) : section === 'integrations' ? (
            <CardsSkeleton />
          ) : section === 'scan' ? (
            <ScanSkeleton />
          ) : table ? (
            <TableSkeleton columns={table.columns} rows={table.rows} />
          ) : (
            <TableSkeleton columns={4} rows={6} />
          )}
        </main>
      </div>
    </div>
  )
}
