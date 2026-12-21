'use client'

import Link from 'next/link'
import { useState, type ReactNode } from 'react'
import { Bell, Boxes, Building2, CheckCircle2, ChevronDown, CircleDollarSign, ClipboardList, Factory, FileBarChart, LayoutDashboard, Link2, Menu, PackageCheck, QrCode, Search, Settings2, ShoppingBag, SlidersHorizontal, Truck, Warehouse, X } from 'lucide-react'
import { type OperationsData } from '@/backend/operations/data'
import { getWorkspaceNavigation, type WorkspaceSection } from '@/lib/workspace-access'
import { human } from './WorkspacePrimitives'
import { roleLabels } from './shared/workspace-labels'
import { WorkspaceContext } from './shared/WorkspaceContext'
import { ProfileAccessMenu } from './ProfileAccessMenu'

const navigationIcons = {
  dashboard: LayoutDashboard,
  integrations: Link2,
  inventory: Boxes,
  planning: SlidersHorizontal,
  production: Factory,
  products: ShoppingBag,
  purchasing: ClipboardList,
  receiving: PackageCheck,
  reports: FileBarChart,
  sales: CircleDollarSign,
  scanner: QrCode,
  settings: Settings2,
  suppliers: Truck,
  warehouses: Warehouse,
} as const

function DemoFlag() {
  return (
    <span className="demo-flag">
      <span aria-hidden="true" className="size-1.5 rounded-full bg-teal-600" />
      Demo data
    </span>
  )
}

export function OperationsApp({
  children,
  data,
  readOnly,
  profiles,
  section,
  user,
}: {
  children: ReactNode
  data: OperationsData
  readOnly: boolean
  profiles: Array<{ id: string; name: string; role: string }>
  section: WorkspaceSection
  user: { automaticAccess: boolean; id: string; name: string; role: string }
}) {
  const [mobileNav, setMobileNav] = useState(false)
  const [query, setQuery] = useState('')
  const [location, setLocation] = useState('All locations')
  const [notice, setNotice] = useState('')

  const currentNavigation = getWorkspaceNavigation(user.role)

  const showNotice = (message: string) => {
    setNotice(message)
    window.setTimeout(() => setNotice(''), 3200)
  }

  return (
    <WorkspaceContext.Provider value={{ data, location, notice, query, readOnly, role: user.role, section, showNotice }}>
      <div className="min-h-screen bg-[#f4f5f4] text-slate-950">
        <aside
          className={`sidebar ${mobileNav ? 'translate-x-0' : '-translate-x-full'} xl:translate-x-0`}
          data-app-sidebar
        >
          <div className="flex h-18 items-center justify-between px-5">
            <Link className="flex items-center gap-3" href="/dashboard">
              <span className="grid size-9 place-items-center rounded-[11px] bg-[#42E4CE] font-bold text-slate-950">
                T
              </span>
              <div>
                <p className="font-semibold tracking-[-0.02em] text-white">Threadline</p>
                <p className="text-[11px] text-slate-400">Apparel operations</p>
              </div>
            </Link>
            <button
              aria-label="Close navigation"
              className="icon-button text-white xl:hidden"
              onClick={() => setMobileNav(false)}
            >
              <X size={19} />
            </button>
          </div>
          <nav
            aria-label="Primary navigation"
            className="mt-3 min-h-0 flex-1 overflow-y-auto px-3 pb-4"
          >
            {currentNavigation.map(({ icon, key, label }) => {
              const Icon = navigationIcons[icon]
              return (
                <Link
                  className={`nav-link ${section === key ? 'nav-link-active' : ''}`}
                  href={`/${key}`}
                  key={key}
                  onClick={() => setMobileNav(false)}
                >
                  <Icon aria-hidden="true" size={17} strokeWidth={section === key ? 2 : 1.65} />
                  <span className="min-w-0 leading-5">{label}</span>
                </Link>
              )
            })}
          </nav>
          <div className="mt-auto border-t border-white/8 p-3">
            <div className="rounded-xl bg-white/6 p-3">
              <p className="truncate text-sm font-medium text-white">{user.name}</p>
              <p className="mt-0.5 text-xs text-slate-400">
                {roleLabels[user.role] ?? human(user.role)}
              </p>
            </div>
          </div>
        </aside>
        {mobileNav && (
          <button
            aria-label="Close navigation overlay"
            className="fixed inset-0 z-30 bg-slate-950/35 lg:hidden"
            onClick={() => setMobileNav(false)}
          />
        )}

        <div className="xl:pl-[252px]" data-app-content>
          <header className="topbar">
            <button
              aria-label="Open navigation"
              className="icon-button xl:hidden"
              onClick={() => setMobileNav(true)}
            >
              <Menu size={20} />
            </button>
            <div className="relative hidden w-full max-w-md sm:block">
              <Search
                aria-hidden="true"
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                size={17}
              />
              <input
                aria-label="Global search"
                className="search-field"
                placeholder="Search styles, SKUs, POs, locations…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
              <kbd className="absolute right-3 top-1/2 hidden -translate-y-1/2 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] text-slate-400 xl:block">
                ⌘ K
              </kbd>
            </div>
            <div className="ml-auto flex items-center gap-2">
              <DemoFlag />
              <label className="location-select">
                <Building2 aria-hidden="true" size={15} />
                <span className="sr-only">Inventory location</span>
                <select value={location} onChange={(event) => setLocation(event.target.value)}>
                  <option>All locations</option>
                  {data.locations.map((item) => (
                    <option key={item.id}>{item.name}</option>
                  ))}
                </select>
                <ChevronDown aria-hidden="true" size={14} />
              </label>
              <button aria-label="Notifications, 3 unread" className="icon-button relative">
                <Bell size={18} />
                <span className="absolute right-2 top-2 size-2 rounded-full bg-amber-500 ring-2 ring-white" />
              </button>
              <ProfileAccessMenu profiles={profiles} user={user} />
            </div>
          </header>

          <main className="mx-auto max-w-[1580px] px-4 py-6 sm:px-7 lg:px-9 lg:py-8">
            {children}
          </main>
        </div>

        {notice && (
          <div className="toast" role="status">
            <CheckCircle2 aria-hidden="true" size={18} />
            <span>{notice}</span>
            <button aria-label="Dismiss notification" onClick={() => setNotice('')}>
              <X size={15} />
            </button>
          </div>
        )}
      </div>
    </WorkspaceContext.Provider>
  )
}
