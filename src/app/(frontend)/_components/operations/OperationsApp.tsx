'use client'

import Link from 'next/link'
import Image from 'next/image'
import { useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Bell,
  Boxes,
  Check,
  CheckCircle2,
  CircleDollarSign,
  ClipboardList,
  Factory,
  FileBarChart,
  Image as ImageIcon,
  LayoutDashboard,
  Link2,
  LoaderCircle,
  LogOut,
  Menu,
  Moon,
  PackageCheck,
  PackageOpen,
  Plus,
  QrCode,
  Search,
  Send,
  Sun,
  ShoppingBag,
  SlidersHorizontal,
  Pencil,
  Power,
  Trash2,
  Truck,
  Undo2,
  Users,
  Warehouse,
  X,
  XCircle,
} from 'lucide-react'
import { useRouter } from 'next/navigation'
import type { OperationsData } from '@/backend/operations/data'
import { niceAxisTicks } from '@/domain/commerce/sales-analytics'
import { canAccessSection, roleLabels, type StaffRole } from '@/backend/access/staff'
import { InventoryActionPanel, type InventoryActionMode } from './inventory/InventoryActionPanel'
import { ProductCatalogPanel } from './products/ProductCatalogPanel'
import { ProductDetailsPanel } from './products/ProductDetailsPanel'
import { AdjustStockPanel } from './inventory/AdjustStockPanel'
import { QrMaker } from './inventory/QrMaker'
import { SaleEntryPanel } from './sales/SaleEntryPanel'
import { ReturnItemsPanel } from './sales/ReturnItemsPanel'
import { CustomerOrdersView, CustomerReturnsView } from './sales/CustomerOrdersView'
import { PurchaseOrderDraftPanel } from './purchase-orders/PurchaseOrderDraftPanel'
import { ReceiveItemsPanel } from './purchase-orders/ReceiveItemsPanel'
import { UserAccountPanel } from './users/UserAccountPanel'
import { SupplierEditorPanel } from './suppliers/SupplierEditorPanel'
import { SupplierCatalogPanel } from './suppliers/SupplierCatalogPanel'
import { WarehousesPanel } from './warehouses/WarehousesPanel'
import { MaterialsProductionPanel } from './production/MaterialsProductionPanel'
import { IntegrationsPanel } from './integrations/IntegrationsPanel'
import { CourierPanel } from './couriers/CourierPanel'
import { LowStockPanel } from './LowStockPanel'
import { DiscrepancyLog } from './discrepancy-log/DiscrepancyLog'
import { matchesCatalogProductQuery } from '@/domain/catalog/search'
import { SalesPerformanceCharts } from './charts/SalesPerformanceCharts'
import { FormModal } from './FormModal'
import { configureProductNav } from './product-nav'
import { SkuLink } from './SkuLink'

const nav = [
  ['dashboard', 'Dashboard', LayoutDashboard],
  ['products', 'Products', ShoppingBag],
  ['inventory', 'Inventory', Boxes],
  ['materials-production', 'Materials & Production', Factory],
  ['warehouses', 'Warehouses', Warehouse],
  ['couriers', 'Couriers', Truck],
  ['sales-returns', 'Sales & Returns', CircleDollarSign],
  ['suppliers', 'Suppliers', Truck],
  ['purchase-orders', 'Purchase Orders', ClipboardList],
  ['planning', 'Planning', SlidersHorizontal],
  ['reports', 'Reports', FileBarChart],
  ['integrations', 'Integrations', Link2],
  ['users', 'Users', Users],
] as const

const titles: Record<string, [string, string]> = {
  dashboard: ['Operations overview', 'Exceptions, inventory health, WIP, and inbound activity.'],
  products: ['Products', 'Manage styles and scan the full style–color–size picture.'],
  inventory: ['Inventory', 'Available, reserved, inbound, and movement history by location.'],
  'materials-production': [
    'Materials & Production',
    'Allocate raw materials and move work orders toward finished goods.',
  ],
  warehouses: [
    'Warehouses & 3PL',
    'Balance stock across internal, partner, and returns locations.',
  ],
  couriers: ['Couriers', 'Manage carriers for order handoff and tracking numbers.'],
  'sales-returns': [
    'Sales & Returns',
    'Review channel orders and route returns by condition and destination.',
  ],
  suppliers: ['Suppliers', 'Lead times, MOQs, supplied variants, and purchasing performance.'],
  'purchase-orders': [
    'Purchase Orders',
    'Review suggested buys, approvals, receiving progress, and landed cost.',
  ],
  planning: [
    'Planning',
    'Compare planned buys, inbound stock, sales, and transparent assumptions.',
  ],
  reports: ['Reports', 'Operational views for inventory, production, procurement, and returns.'],
  integrations: [
    'Integrations',
    'Prototype connection states only — no external services are connected.',
  ],
  users: ['Users & Access', 'Assign operational roles and location-specific access.'],
  scan: ['Mobile scanner', 'Scanner-ready prototype for receiving, counts, and picking.'],
}

const canUseScanner = (role: string) =>
  ['administrator', 'inventory', 'manager', 'production'].includes(role)

const formatDate = (value: string | null) =>
  value
    ? new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(
        new Date(value),
      )
    : 'Not set'
const money = (value: number) =>
  `${process.env.NEXT_PUBLIC_CURRENCY_SYMBOL ?? '¤'}${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const human = (value: string) =>
  value.replaceAll('-', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())

function Status({ value }: { value: string }) {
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

function Empty({ title, body, action }: { title: string; body: string; action?: React.ReactNode }) {
  return (
    <div className="empty-state">
      <PackageOpen aria-hidden="true" size={24} />
      <p className="mt-3 font-semibold text-slate-900">{title}</p>
      <p className="mt-1 max-w-sm text-sm leading-6 text-slate-500">{body}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

type DrawerState =
  | { type: 'po-draft'; sku?: string }
  | { type: 'return'; reference: string }
  | { type: 'sale-entry' }
  | { type: 'receive'; po: OperationsData['purchaseOrders'][number] }
  | { type: 'scan' }
  | {
      type: 'inventory-action'
      mode: InventoryActionMode
      productId?: string
      variantId?: string
    }
  | { type: 'product-details'; productId: string }
  | {
      type: 'catalog-form'
      mode: 'product' | 'edit-product' | 'variants' | 'supplier-product'
      productId?: string
      supplierId?: string
    }
  | { type: 'supplier-form'; mode: 'create' | 'edit'; target?: OperationsData['suppliers'][number] }
  | { type: 'adjust-stock' }
  | {
      type: 'user-form'
      mode: 'create' | 'edit'
      target?: OperationsData['users'][number]
    }
  | null

export function OperationsApp({
  data,
  section,
  user,
  initialTheme = 'light',
}: {
  data: OperationsData
  section: string
  user: { name: string; role: string }
  initialTheme?: 'dark' | 'light'
}) {
  const router = useRouter()
  const [mobileNav, setMobileNav] = useState(false)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [drawer, setDrawer] = useState<DrawerState>(null)
  const [notice, setNotice] = useState('')
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [notificationPending, setNotificationPending] = useState('')
  const notificationLockRef = useRef(false)
  const [theme, setTheme] = useState<'dark' | 'light'>(initialTheme)
  const [logoutPending, setLogoutPending] = useState(false)
  const logoutPendingRef = useRef(false)

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem('threadline-theme')
      if (stored === 'dark' || stored === 'light') {
        if (stored !== initialTheme) {
          setTheme(stored)
          document.cookie = `threadline-theme=${stored}; path=/; max-age=31536000; samesite=lax`
        }
      }
    } catch (error) {
      if (!(error instanceof DOMException)) throw error
      setNotice('Theme preference is unavailable in this browser session.')
      window.setTimeout(() => setNotice(''), 3200)
    }
  }, [initialTheme])

  useEffect(() => {
    configureProductNav(
      (productId) => setDrawer({ type: 'product-details', productId }),
      data.variants,
    )
  }, [data.variants])

  const lowStock = data.variants.filter((item) => item.available <= item.reorderPoint)
  const totalUnits = data.variants.reduce((sum, item) => sum + item.stock, 0)
  const reservedUnits = data.variants.reduce((sum, item) => sum + item.reserved, 0)
  const inboundUnits = data.variants.reduce((sum, item) => sum + item.inbound, 0)
  const openPoUnits = data.purchaseOrders
    .filter((po) => !['received', 'rejected'].includes(po.status))
    .reduce((sum, po) => sum + po.items.reduce((acc, item) => acc + item.outstanding, 0), 0)
  const unreadNotifications = data.notifications.filter((item) => !item.readAt).length

  async function followNotification(notification: OperationsData['notifications'][number]) {
    if (notificationLockRef.current) return
    notificationLockRef.current = true
    setNotificationPending(notification.id)
    setNotificationsOpen(false)
    try {
      const response = await fetch('/api/app/operations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'mark-notification-read',
          notificationId: notification.id,
        }),
      })
      const result = (await response.json()) as { error?: string }
      if (!response.ok) throw new Error(result.error ?? 'Unable to mark the notification as read.')
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Unable to mark the notification as read.')
      window.setTimeout(() => setNotice(''), 4000)
    } finally {
      const entityId = encodeURIComponent(String(notification.entityId))
      const destination =
        notification.entityType === 'purchase_order'
          ? `/admin/purchase-orders#purchase-order-${entityId}`
          : notification.entityType === 'return'
            ? `/admin/sales-returns#return-${entityId}`
            : `/admin/sales-returns#customer-order-${entityId}`
      router.push(destination)
      notificationLockRef.current = false
      setNotificationPending('')
    }
  }

  async function markAllNotificationsRead() {
    if (notificationLockRef.current) return
    notificationLockRef.current = true
    setNotificationPending('all')
    try {
      const response = await fetch('/api/app/operations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'mark-all-notifications-read' }),
      })
      if (!response.ok) {
        const body = (await response.json()) as { error?: string }
        throw new Error(body.error ?? 'Unable to mark notifications as read.')
      }
      router.refresh()
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Unable to mark notifications as read.')
      window.setTimeout(() => setNotice(''), 4000)
    } finally {
      notificationLockRef.current = false
      setNotificationPending('')
    }
  }

  async function logout() {
    if (logoutPendingRef.current) return
    logoutPendingRef.current = true
    setLogoutPending(true)
    try {
      const response = await fetch('/api/app/logout', { method: 'POST' })
      if (!response.ok) throw new Error('Unable to sign out. Please try again.')
      router.replace('/login')
      router.refresh()
    } catch (logoutError) {
      setNotice(logoutError instanceof Error ? logoutError.message : 'Unable to sign out.')
      logoutPendingRef.current = false
      setLogoutPending(false)
    }
  }

  const roleAllowed = (key: string) => canAccessSection(user.role as StaffRole, key)

  const showNotice = (message: string) => {
    setNotice(message)
    window.setTimeout(() => setNotice(''), 3200)
  }

  function toggleTheme() {
    const nextTheme = theme === 'dark' ? 'light' : 'dark'
    setTheme(nextTheme)
    try {
      window.localStorage.setItem('threadline-theme', nextTheme)
      document.cookie = `threadline-theme=${nextTheme}; path=/; max-age=31536000; samesite=lax`
    } catch (error) {
      if (!(error instanceof DOMException)) throw error
      showNotice('Theme changed for this session, but could not be saved.')
    }
  }

  const detailProduct =
    drawer?.type === 'product-details'
      ? data.products.find((product) => product.id === drawer.productId)
      : undefined

  const q = query.trim().toLowerCase()
  const matches = (...parts: Array<string | number | null | undefined>) =>
    !q || parts.filter(Boolean).join(' ').toLowerCase().includes(q)

  return (
    <div className="operations-shell min-h-screen" data-theme={theme}>
      <aside
        className={`sidebar ${mobileNav ? 'translate-x-0' : '-translate-x-full'} xl:translate-x-0`}
        data-app-sidebar
      >
        <div className="flex h-18 items-center justify-between px-5">
          <Link className="flex items-center gap-3" href="/admin/dashboard">
            <span className="grid size-9 place-items-center rounded-[11px] bg-teal-300 font-bold text-slate-950">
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
        <nav aria-label="Primary navigation" className="mt-3 overflow-y-auto px-3 pb-4">
          {nav
            .filter(([key]) => roleAllowed(key))
            .map(([key, label, Icon]) => (
              <Link
                className={`nav-link ${section === key ? 'nav-link-active' : ''}`}
                href={`/admin/${key}`}
                key={key}
                onClick={() => setMobileNav(false)}
              >
                <Icon aria-hidden="true" size={17} strokeWidth={section === key ? 2 : 1.65} />
                {label}
              </Link>
            ))}
        </nav>
        <div className="mt-auto border-t border-white/8 p-3">
          {canUseScanner(user.role) && (
            <button
              className="mb-2 flex min-h-10 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-teal-200 hover:bg-white/8"
              onClick={() => setDrawer({ type: 'scan' })}
              type="button"
            >
              <QrCode aria-hidden="true" size={17} />
              Open scanner
            </button>
          )}
          <div className="rounded-xl bg-white/6 p-3">
            <p className="truncate text-sm font-medium text-white">{user.name}</p>
            <p className="mt-0.5 text-xs text-slate-400">
              {roleLabels[user.role as StaffRole] ?? human(user.role)}
            </p>
            <button
              aria-busy={logoutPending}
              className="mt-3 flex min-h-9 w-full items-center gap-2 rounded-lg px-2 text-sm text-slate-400 hover:bg-white/8 hover:text-white"
              disabled={logoutPending}
              onClick={logout}
              type="button"
            >
              {logoutPending ? (
                <LoaderCircle aria-hidden="true" className="animate-spin" size={16} />
              ) : (
                <LogOut aria-hidden="true" size={16} />
              )}
              {logoutPending ? 'Signing out…' : 'Sign out'}
            </button>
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
              Ctrl/⌘ K
            </kbd>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <button
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              className="icon-button theme-toggle"
              onClick={toggleTheme}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              type="button"
            >
              {theme === 'dark' ? (
                <Sun aria-hidden="true" size={17} />
              ) : (
                <Moon aria-hidden="true" size={17} />
              )}
              <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
            </button>
            <div className="relative">
              <button
                aria-expanded={notificationsOpen}
                aria-label={`Notifications, ${unreadNotifications} unread`}
                className="icon-button relative"
                onClick={() => setNotificationsOpen((open) => !open)}
                type="button"
              >
                <Bell aria-hidden="true" size={18} />
                {unreadNotifications > 0 && (
                  <span className="notification-count">
                    {unreadNotifications > 9 ? '9+' : unreadNotifications}
                  </span>
                )}
              </button>
              {notificationsOpen && (
                <section aria-label="Notifications" className="notification-popover">
                  <header>
                    <strong>Notifications</strong>
                    <div className="flex items-center gap-2">
                      <span>{unreadNotifications} unread</span>
                      {unreadNotifications > 0 && (
                        <button
                          className="text-action"
                          disabled={Boolean(notificationPending)}
                          onClick={() => void markAllNotificationsRead()}
                          type="button"
                        >
                          Mark all as read
                        </button>
                      )}
                    </div>
                  </header>
                  {data.notifications.length ? (
                    <div className="notification-list">
                      {data.notifications.map((notification) => (
                        <button
                          aria-label={`${notification.readAt ? 'Read' : 'Unread'}: ${notification.title}. ${notification.message}`}
                          className="notification-item"
                          data-read={Boolean(notification.readAt)}
                          disabled={Boolean(notificationPending)}
                          key={notification.id}
                          onClick={() => void followNotification(notification)}
                          type="button"
                        >
                          <span>{notification.title}</span>
                          <span>{notification.message}</span>
                          <time dateTime={notification.createdAt}>
                            {formatDate(notification.createdAt)}
                          </time>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="notification-empty">No order or purchasing updates yet.</p>
                  )}
                  {notificationPending && (
                    <p className="notification-pending" role="status">
                      Opening update…
                    </p>
                  )}
                </section>
              )}
            </div>
            <div className="relative">
              <button
                aria-expanded={userMenuOpen}
                aria-haspopup="menu"
                aria-label="Open user menu"
                className="user-avatar"
                onClick={() => setUserMenuOpen((open) => !open)}
                type="button"
              >
                {user.name
                  .split(' ')
                  .map((part) => part[0])
                  .slice(0, 2)
                  .join('')}
              </button>
              {userMenuOpen && (
                <div className="user-menu" role="menu">
                  <Link
                    className="user-menu-item"
                    href="/admin/settings"
                    onClick={() => setUserMenuOpen(false)}
                    role="menuitem"
                  >
                    Settings
                  </Link>
                  <Link
                    className="user-menu-item"
                    href="/login"
                    onClick={() => setUserMenuOpen(false)}
                    role="menuitem"
                  >
                    Switch user
                  </Link>
                  <button
                    className="user-menu-item"
                    disabled={logoutPending}
                    onClick={logout}
                    role="menuitem"
                    type="button"
                  >
                    {logoutPending ? 'Signing out…' : 'Sign out'}
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-[1580px] px-4 py-6 sm:px-7 lg:px-9 lg:py-8">
          <header className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <div className="flex items-center gap-2 text-xs font-medium text-teal-700">
                <span>{formatDate(new Date().toISOString())}</span>
              </div>
              <h1 className="mt-2 text-balance text-[30px] font-semibold leading-tight tracking-[-0.035em] text-slate-950 sm:text-[34px]">
                {titles[section]?.[0] ?? 'Operations'}
              </h1>
              <p className="mt-2 max-w-2xl text-pretty text-sm leading-6 text-slate-500">
                {titles[section]?.[1]}
              </p>
            </div>
          </header>

          {section === 'dashboard' && (
            <div className="space-y-6">
              <Dashboard
                data={data}
                inboundUnits={inboundUnits}
                lowStock={lowStock}
                openPoUnits={openPoUnits}
                reservedUnits={reservedUnits}
                totalUnits={totalUnits}
                onDraftPO={(sku) => setDrawer({ type: 'po-draft', sku })}
                onOpenProduct={(productId) => setDrawer({ type: 'product-details', productId })}
              />
              <LowStockPanel />
            </div>
          )}
          {section === 'products' && (
            <ProductsView
              activeProductId={drawer?.type === 'product-details' ? drawer.productId : undefined}
              data={data}
              query={query}
              role={user.role}
              onQueryChange={setQuery}
              onAddProduct={() => setDrawer({ type: 'catalog-form', mode: 'product' })}
              onOpenProduct={(productId) => setDrawer({ type: 'product-details', productId })}
            />
          )}
          {section === 'inventory' && (
            <InventoryView
              data={{
                ...data,
                variants: data.variants.filter((variant) =>
                  matches(variant.sku, variant.product, variant.color, variant.size),
                ),
              }}
              onAdjustStock={() => setDrawer({ type: 'adjust-stock' })}
              onQrStockIn={() => setDrawer({ type: 'inventory-action', mode: 'qr-stock-in' })}
              onQrStockOut={() => setDrawer({ type: 'inventory-action', mode: 'qr-stock-out' })}
              role={user.role}
            />
          )}
          {section === 'materials-production' &&
            (data.materials.length || data.workOrders.length ? (
              <MaterialsProductionPanel data={data} role={user.role} onComplete={showNotice} />
            ) : (
              <MaterialsProductionView data={data} />
            ))}
          {section === 'warehouses' &&
            (data.locations.length || data.transfers.length ? (
              <WarehousesPanel
                data={{
                  ...data,
                  locations: data.locations.filter((location) =>
                    matches(location.name, location.code),
                  ),
                  locationInventory: data.locationInventory.filter((item) =>
                    matches(item.warehouse, item.product, item.sku),
                  ),
                  transfers: data.transfers.filter((transfer) =>
                    matches(transfer.number, transfer.source, transfer.destination),
                  ),
                }}
                onComplete={showNotice}
                role={user.role}
              />
            ) : (
              <WarehousesView data={data} />
            ))}
          {section === 'couriers' && (
            <CourierPanel
              data={{
                ...data,
                couriers: data.couriers.filter((courier) => matches(courier.name, courier.code)),
              }}
              onComplete={showNotice}
              role={user.role}
            />
          )}
          {section === 'sales-returns' && (
            <div className="space-y-6">
              <CustomerOrdersView
                couriers={data.couriers}
                orders={data.customerOrders.filter((order) =>
                  matches(order.number, order.customerName),
                )}
                role={user.role}
                variants={data.variants}
              />
              <CustomerReturnsView
                returns={data.customerReturns.filter((entry) =>
                  matches(entry.number, entry.orderNumber, entry.reason),
                )}
                role={user.role}
              />
              <SalesReturnsView
                data={{
                  ...data,
                  sales: data.sales.filter((sale) => matches(sale.reference, sale.channel)),
                }}
                onRecordSale={() => setDrawer({ type: 'sale-entry' })}
                onReturn={(reference) => setDrawer({ type: 'return', reference })}
              />
            </div>
          )}
          {section === 'suppliers' && (
            <SuppliersView
              data={{
                ...data,
                suppliers: data.suppliers.filter((supplier) =>
                  matches(supplier.name, supplier.contact, supplier.phone),
                ),
              }}
              onCreate={() => setDrawer({ type: 'supplier-form', mode: 'create' })}
              onCreateProduct={(supplierId) =>
                setDrawer({ type: 'catalog-form', mode: 'supplier-product', supplierId })
              }
              onEdit={(target) => setDrawer({ type: 'supplier-form', mode: 'edit', target })}
              onNotice={showNotice}
              role={user.role}
            />
          )}
          {section === 'purchase-orders' && (
            <PurchaseOrdersView
              data={{
                ...data,
                purchaseOrders: data.purchaseOrders.filter((po) =>
                  matches(po.number, po.supplier, po.status),
                ),
              }}
              onNew={() => setDrawer({ type: 'po-draft' })}
              onReceive={(po) => setDrawer({ type: 'receive', po })}
              role={user.role}
              onNotice={showNotice}
            />
          )}
          {section === 'planning' && (
            <PlanningView data={data} onDraftPO={(sku) => setDrawer({ type: 'po-draft', sku })} />
          )}
          {section === 'reports' && <ReportsView data={data} />}
          {section === 'integrations' &&
            (data.integrations.length ? (
              <IntegrationsPanel data={data} role={user.role} onComplete={showNotice} />
            ) : (
              <IntegrationsView data={data} />
            ))}
          {section === 'users' && (
            <UsersView
              data={data}
              onCreate={() => setDrawer({ type: 'user-form', mode: 'create' })}
              onEdit={(target) => setDrawer({ type: 'user-form', mode: 'edit', target })}
            />
          )}
          {section === 'scan' && (
            <ScannerView data={data} onComplete={showNotice} role={user.role} />
          )}
        </main>
      </div>

      {drawer?.type === 'po-draft' && (
        <Drawer
          onClose={() => setDrawer(null)}
          subtitle="Create a draft that stays pending until a manager approves it"
          title="Draft purchase order"
        >
          <PurchaseOrderDraftPanel
            data={data}
            initialSku={drawer.sku}
            onClose={() => setDrawer(null)}
            onComplete={showNotice}
            role={user.role}
          />
        </Drawer>
      )}
      {drawer?.type === 'sale-entry' && (
        <Drawer
          compact
          onClose={() => setDrawer(null)}
          subtitle="Record a completed order against live stock balances"
          title="Record sale"
        >
          <SaleEntryPanel
            data={data}
            onClose={() => setDrawer(null)}
            onComplete={showNotice}
            role={user.role}
          />
        </Drawer>
      )}
      {drawer?.type === 'return' && (
        <Drawer
          compact
          onClose={() => setDrawer(null)}
          subtitle={`${drawer.reference} · restock returned units`}
          title="Process return"
        >
          <ReturnItemsPanel
            data={data}
            reference={drawer.reference}
            onClose={() => setDrawer(null)}
            onComplete={showNotice}
            role={user.role}
          />
        </Drawer>
      )}
      {drawer?.type === 'receive' && (
        <Drawer
          compact
          onClose={() => setDrawer(null)}
          subtitle={`${drawer.po.number} · record accepted quantities per line`}
          title="Receive purchase order"
        >
          <ReceiveItemsPanel
            po={drawer.po}
            onClose={() => setDrawer(null)}
            onComplete={showNotice}
            role={user.role}
          />
          <DiscrepancyLog poId={drawer.po.id} />
        </Drawer>
      )}
      {drawer?.type === 'scan' && (
        <Drawer
          compact
          onClose={() => setDrawer(null)}
          subtitle="Read product, variant, quantity, and size from a box label"
          title="QR stock in"
        >
          <InventoryActionPanel
            data={data}
            mode="qr-stock-in"
            onClose={() => setDrawer(null)}
            onComplete={showNotice}
            role={user.role}
          />
        </Drawer>
      )}
      {drawer?.type === 'inventory-action' && (
        <Drawer
          compact
          onClose={() => setDrawer(null)}
          subtitle={
            drawer.mode === 'stock-in'
              ? 'Increase a variant through an audited stock event'
              : drawer.mode === 'qr-stock-in'
                ? 'Scan a box QR to add stock'
                : drawer.mode === 'qr-stock-out'
                  ? 'Scan a box QR to remove stock'
                  : 'Permanently remove a product that has no variants'
          }
          title={
            drawer.mode === 'stock-in'
              ? 'Stock in'
              : drawer.mode === 'qr-stock-in'
                ? 'QR stock in'
                : drawer.mode === 'qr-stock-out'
                  ? 'QR stock out'
                  : 'Delete product'
          }
        >
          <InventoryActionPanel
            data={data}
            mode={drawer.mode}
            onClose={() => setDrawer(null)}
            onComplete={showNotice}
            productId={drawer.productId}
            role={user.role}
            variantId={drawer.variantId}
          />
        </Drawer>
      )}
      {drawer?.type === 'product-details' && (
        <Drawer
          centered
          onClose={() => setDrawer(null)}
          subtitle={
            detailProduct
              ? `ID ${detailProduct.styleCode} · ${detailProduct.category}`
              : 'Product details'
          }
          title={detailProduct?.name ?? 'Product details'}
        >
          <ProductDetailsPanel
            data={data}
            onAddVariants={(productId) =>
              setDrawer({ type: 'catalog-form', mode: 'variants', productId })
            }
            onDelete={(productId) =>
              setDrawer({ type: 'inventory-action', mode: 'delete-product', productId })
            }
            onEdit={(productId) =>
              setDrawer({ type: 'catalog-form', mode: 'edit-product', productId })
            }
            onReplenish={(sku) => setDrawer({ type: 'po-draft', sku })}
            onStockIn={(productId, variantId) =>
              setDrawer({ type: 'inventory-action', mode: 'stock-in', productId, variantId })
            }
            productId={drawer.productId}
            role={user.role}
          />
        </Drawer>
      )}
      {drawer?.type === 'catalog-form' && (
        <Drawer
          onClose={() => setDrawer(null)}
          subtitle={
            drawer.mode === 'product'
              ? 'Create a product, then add size groups and color SKUs'
              : drawer.mode === 'edit-product'
                ? 'Edit catalog metadata only; stock and variant history stay unchanged'
                : drawer.mode === 'supplier-product'
                  ? 'Create a product and its supplier-owned variants together'
                  : 'Add multiple size and color SKUs with their own stock balances'
          }
          title={
            drawer.mode === 'product'
              ? 'Add product'
              : drawer.mode === 'edit-product'
                ? 'Edit product details'
                : drawer.mode === 'supplier-product'
                  ? 'Create product from supplier'
                  : 'Add variants'
          }
        >
          <ProductCatalogPanel
            data={data}
            mode={drawer.mode}
            onClose={() => setDrawer(null)}
            onComplete={showNotice}
            productId={drawer.productId}
            supplierId={drawer.supplierId}
          />
        </Drawer>
      )}
      {drawer?.type === 'supplier-form' && (
        <Drawer
          compact
          onClose={() => setDrawer(null)}
          subtitle={
            drawer.mode === 'create'
              ? 'Add a database-backed supplier record'
              : 'Update the supplier record used by purchasing'
          }
          title={drawer.mode === 'create' ? 'Add supplier' : 'Edit supplier'}
        >
          <SupplierEditorPanel
            onClose={() => setDrawer(null)}
            onComplete={showNotice}
            supplier={drawer.target}
          />
        </Drawer>
      )}
      {drawer?.type === 'adjust-stock' && (
        <Drawer
          compact
          onClose={() => setDrawer(null)}
          subtitle="A reason and audit reference are required"
          title="Adjust stock"
        >
          <AdjustStockPanel
            data={data}
            onClose={() => setDrawer(null)}
            onComplete={showNotice}
            role={user.role}
          />
        </Drawer>
      )}
      {drawer?.type === 'user-form' && (
        <Drawer
          compact
          onClose={() => setDrawer(null)}
          subtitle={
            drawer.mode === 'create'
              ? 'Creates a Supabase Auth login plus a staff record in one step'
              : 'Update the name, role, and access of this account'
          }
          title={drawer.mode === 'create' ? 'Create staff account' : 'Edit staff account'}
        >
          <UserAccountPanel
            mode={drawer.mode}
            onClose={() => setDrawer(null)}
            onComplete={showNotice}
            target={drawer.target}
          />
        </Drawer>
      )}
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
  )
}

function Dashboard({
  data,
  totalUnits,
  reservedUnits,
  inboundUnits,
  openPoUnits,
  lowStock,
  onDraftPO,
  onOpenProduct,
}: {
  data: OperationsData
  totalUnits: number
  reservedUnits: number
  inboundUnits: number
  openPoUnits: number
  lowStock: OperationsData['variants']
  onDraftPO: (sku: string) => void
  onOpenProduct: (productId: string) => void
}) {
  const brokenRuns = new Set(lowStock.map((item) => item.productId)).size
  const openOrders = data.purchaseOrders.filter(
    (po) => !['received', 'rejected'].includes(po.status),
  )
  const recentSales = data.sales.reduce((sum, sale) => sum + sale.itemCount, 0)
  const grossSales = data.sales.reduce((sum, sale) => sum + sale.total, 0)
  const latestTimeline = data.stockTimeline[data.stockTimeline.length - 1]
  const hasInboundHistory = data.stockTimeline.some((point) => point.inbound > 0)
  const hasReservedHistory = data.stockTimeline.some((point) => point.reserved > 0)
  const inboundShown = hasInboundHistory ? (latestTimeline?.inbound ?? 0) : inboundUnits
  const reservedShown = hasReservedHistory ? (latestTimeline?.reserved ?? 0) : reservedUnits
  const channelTotals = new Map<string, number>()
  for (const sale of data.sales) {
    channelTotals.set(sale.channel, (channelTotals.get(sale.channel) ?? 0) + sale.total)
  }
  const channelColors = ['#0d9488', '#0ea5e9', '#fbbf24', '#94a3b8', '#fb7185']
  const channelMix = [...channelTotals.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([channel, total], index) => ({
      color: channelColors[index % channelColors.length],
      label: channel,
      percent: grossSales ? Math.round((total / grossSales) * 100) : 0,
      value: total,
    }))
    .slice(0, 5)
  return (
    <div className="space-y-6">
      <section aria-label="Inventory summary" className="kpi-band">
        <Metric label="Units in stock" value={totalUnits} detail={`${reservedUnits} reserved`} />
        <Metric
          label="Low-stock variants"
          value={lowStock.length}
          detail={`${brokenRuns} ${brokenRuns === 1 ? 'style requires' : 'styles require'} action`}
          alert
        />
        <Metric
          label="Recorded sales"
          value={data.sales.length}
          detail={`${recentSales} units · ${money(grossSales)} gross`}
        />
        <Metric
          label="Open purchase orders"
          value={openOrders.length}
          detail={`${openPoUnits} units inbound`}
        />
        <Metric
          label="Returns processed"
          value={data.transactions.filter((item) => item.type === 'return').length}
          detail="Recorded return events"
        />
        <Metric
          alert
          label="Damaged returns"
          value={data.customerReturns.filter((item) => item.condition === 'damaged').length}
          detail="Held in Returns / Quarantine"
        />
      </section>

      <div className="grid gap-6 xl:grid-cols-[1.42fr_.58fr]">
        <section className="surface">
          <SectionHeading
            action={<Link href="/admin/inventory">View all inventory</Link>}
            subtitle="Live balances from the inventory table"
            title="Inventory health"
          />
          <div className="space-y-4 px-5 pb-5">
            <div className="chart-shell">
              <StockTimelineChart
                fallback={{
                  inbound: hasInboundHistory ? null : inboundUnits,
                  reserved: hasReservedHistory ? null : reservedUnits,
                }}
                timeline={data.stockTimeline}
              />
            </div>
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              <ChartLegend color="bg-teal-600" label="On hand" value={totalUnits} />
              <ChartLegend color="bg-sky-400" label="Inbound" value={inboundShown} />
              <ChartLegend color="bg-amber-400" label="Reserved" value={reservedShown} />
            </div>
            <div className="rounded-lg bg-slate-50 p-3 text-xs leading-5 text-slate-500">
              The line tracks total units on hand across the last 30 days, reconstructed from the
              inventory ledger.
            </div>
          </div>
        </section>
        <section className="surface">
          <SectionHeading subtitle="Share of recorded sales by channel" title="Sales mix" />
          {channelMix.length ? (
            <div className="space-y-5 px-5 pb-5">
              <div className="pie-wrap">
                <svg aria-label="Sales mix by channel" role="img" viewBox="0 0 120 120">
                  {(() => {
                    const radius = 44
                    const circumference = 2 * Math.PI * radius
                    let offset = circumference * 0.25
                    return channelMix.map((item) => {
                      const length = grossSales ? (item.value / grossSales) * circumference : 0
                      const dash = `${Math.max(length - 2, 0)} ${circumference - Math.max(length - 2, 0)}`
                      const element = (
                        <circle
                          cx="60"
                          cy="60"
                          fill="none"
                          key={item.label}
                          r={radius}
                          stroke={item.color}
                          strokeDasharray={dash}
                          strokeDashoffset={offset}
                          strokeLinecap="butt"
                          strokeWidth="16"
                        />
                      )
                      offset -= length
                      return element
                    })
                  })()}
                </svg>
                <div className="pie-center">
                  <strong>{money(grossSales)}</strong>
                  <span>gross sales</span>
                </div>
              </div>
              <div className="space-y-2">
                {channelMix.map((item) => (
                  <div className="flex items-center gap-3 text-sm" key={item.label}>
                    <span
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ background: item.color }}
                    />
                    <span className="min-w-0 flex-1 truncate font-medium text-slate-700">
                      {item.label}
                    </span>
                    <span className="tabular text-slate-500">{item.percent}%</span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <Empty
              body="Record a sale to see the channel mix build up."
              title="No sales recorded yet"
            />
          )}
        </section>
      </div>

      <SalesPerformanceCharts data={data.salesAnalytics} />

      <div className="grid gap-6 xl:grid-cols-[1.15fr_.85fr]">
        <section className="surface">
          <SectionHeading
            action={<Link href="/admin/inventory">Open inventory</Link>}
            subtitle="Low availability and broken size runs"
            title="Exceptions requiring attention"
          />
          <div className="divide-y divide-slate-100">
            {lowStock.slice(0, 5).map((item) => (
              <div className="exception-row" key={item.id}>
                <span className="exception-icon">
                  <AlertTriangle size={16} />
                </span>
                <div className="min-w-0 flex-1">
                  <button
                    className="block truncate text-left text-sm font-semibold text-slate-900 hover:underline"
                    onClick={() => onOpenProduct(item.productId)}
                    type="button"
                  >
                    {item.product} · {item.color} / {item.size}
                  </button>
                  <p className="mt-1 text-xs text-slate-500">
                    {item.available} available · reorder at {item.reorderPoint}
                  </p>
                </div>
                <Status value={item.available === 0 ? 'Broken size run' : 'Low stock'} />
                <button className="text-action" onClick={() => onDraftPO(item.sku)}>
                  Draft PO
                </button>
              </div>
            ))}
            {!lowStock.length && (
              <p className="px-5 py-6 text-sm text-slate-500">
                Every variant is above its reorder point.
              </p>
            )}
          </div>
        </section>
        <section className="surface">
          <SectionHeading
            action={<Link href="/admin/purchase-orders">Open purchase orders</Link>}
            subtitle="Purchase orders in flight"
            title="Inbound shipments"
          />
          <div className="divide-y divide-slate-100 px-5">
            {data.purchaseOrders.slice(0, 4).map((po) => (
              <div className="flex items-center gap-4 py-4" key={po.id}>
                <span className="grid size-9 place-items-center rounded-lg bg-sky-50 text-sky-700">
                  <Truck size={16} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-900">{po.number}</p>
                  <p className="mt-1 truncate text-xs text-slate-500">
                    {po.supplier} · created {formatDate(po.createdAt)}
                  </p>
                </div>
                <Status value={po.status} />
              </div>
            ))}
            {!data.purchaseOrders.length && (
              <p className="py-6 text-sm text-slate-500">No purchase orders yet.</p>
            )}
          </div>
        </section>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <DataList
          action={<Link href="/admin/inventory">Open inventory</Link>}
          empty="No movements yet"
          rows={data.transactions.slice(0, 5).map((item) => ({
            title: `${item.sku} · ${human(item.type)}`,
            detail: item.reference || item.reason || 'No reference recorded',
            end: `${item.quantity > 0 ? '+' : ''}${item.quantity}`,
          }))}
          subtitle="Latest inventory-changing events"
          title="Recent stock movements"
        />
        <DataList
          action={<Link href="/admin/integrations">Open integrations</Link>}
          empty="No integrations configured"
          rows={data.integrations.slice(0, 5).map((integration) => ({
            title: integration.name,
            detail: integration.result,
            node: <Status value={integration.status} />,
          }))}
          subtitle="Connect external services later"
          title="Integration status"
        />
      </div>
    </div>
  )
}

function ProductsView({
  data,
  query,
  role,
  activeProductId,
  onQueryChange,
  onAddProduct,
  onOpenProduct,
}: {
  data: OperationsData
  query: string
  role: string
  activeProductId?: string
  onQueryChange: (query: string) => void
  onAddProduct: () => void
  onOpenProduct: (productId: string) => void
}) {
  const canCreate = ['administrator', 'inventory', 'manager'].includes(role)
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [stockFilter, setStockFilter] = useState('all')
  const filtered = data.products.filter((product) => {
    const variants = data.variants.filter((variant) => variant.productId === product.id)
    if (!matchesCatalogProductQuery(product, variants, query)) return false
    if (categoryFilter !== 'all' && product.category !== categoryFilter) return false

    const outOfStock = variants.length > 0 && variants.every((variant) => variant.available <= 0)
    const needsAttention = variants.some((variant) => variant.available <= variant.reorderPoint)
    if (stockFilter === 'needs-attention' && !needsAttention) return false
    if (stockFilter === 'out-of-stock' && !outOfStock) return false
    if (stockFilter === 'no-variants' && variants.length > 0) return false
    return true
  })

  if (!data.products.length) {
    return (
      <section className="catalog-shell">
        <Empty
          body="Create a product style and its size and color variants to start the catalog."
          title="No styles yet"
          action={
            canCreate ? (
              <button className="primary-button" onClick={onAddProduct} type="button">
                <Plus aria-hidden="true" size={15} /> Add product
              </button>
            ) : undefined
          }
        />
      </section>
    )
  }

  return (
    <section className="catalog-shell">
      <div className="catalog-toolbar">
        <div>
          <h2>Style catalog</h2>
          <p>
            {filtered.length} of {data.products.length} styles · search by style, SKU, color, or
            size
          </p>
        </div>
        <div className="catalog-controls">
          <label className="catalog-mobile-search">
            <span className="sr-only">Search styles, SKUs, colors, or sizes</span>
            <Search aria-hidden="true" size={16} />
            <input
              onChange={(event) => onQueryChange(event.target.value)}
              placeholder="Search styles, SKUs, colors, sizes"
              type="search"
              value={query}
            />
          </label>
          <label>
            <span className="sr-only">Filter by category</span>
            <select
              aria-label="Filter by category"
              className="catalog-filter"
              onChange={(event) => setCategoryFilter(event.target.value)}
              value={categoryFilter}
            >
              <option value="all">All categories</option>
              {data.categories.map((category) => (
                <option key={category.id} value={category.name}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="sr-only">Filter by stock status</span>
            <select
              aria-label="Filter by stock status"
              className="catalog-filter"
              onChange={(event) => setStockFilter(event.target.value)}
              value={stockFilter}
            >
              <option value="all">All stock states</option>
              <option value="needs-attention">Needs attention</option>
              <option value="out-of-stock">Out of stock</option>
              <option value="no-variants">No variants</option>
            </select>
          </label>
          {canCreate && (
            <button className="primary-button" onClick={onAddProduct} type="button">
              <Plus aria-hidden="true" size={15} /> Add product
            </button>
          )}
        </div>
      </div>

      {filtered.length ? (
        <div className="catalog-card-grid">
          {filtered.map((product, index) => {
            const productVariants = data.variants.filter(
              (variant) => variant.productId === product.id,
            )
            const activeVariants = productVariants.filter((variant) => variant.isActive)
            const thumbnail =
              activeVariants.find((variant) => variant.images.length)?.images[0] ??
              productVariants.find((variant) => variant.images.length)?.images[0]
            const lowCount = activeVariants.filter(
              (variant) => variant.available <= variant.reorderPoint,
            ).length
            const available = activeVariants.reduce(
              (total, variant) => total + variant.available,
              0,
            )
            const sizes = [...new Set(activeVariants.map((variant) => variant.size))]
            const colors = [...new Set(activeVariants.map((variant) => variant.color))]
            const outOfStock =
              activeVariants.length > 0 && activeVariants.every((variant) => variant.available <= 0)
            const level = !activeVariants.length
              ? 'none'
              : outOfStock
                ? 'out'
                : lowCount
                  ? 'low'
                  : 'healthy'
            const stockLabel =
              level === 'none'
                ? productVariants.length
                  ? 'No active variants'
                  : 'No variants'
                : level === 'out'
                  ? 'Out of stock'
                  : level === 'low'
                    ? `${lowCount} low`
                    : 'Healthy'
            const needle = query.trim().toLowerCase()
            const matchingVariant = needle
              ? productVariants.find((variant) =>
                  `${variant.sku} ${variant.color} ${variant.size}`.toLowerCase().includes(needle),
                )
              : undefined

            return (
              <article
                className="catalog-card"
                data-active={activeProductId === product.id}
                data-level={level}
                key={product.id}
              >
                <button
                  aria-haspopup="dialog"
                  aria-label={`View details for ${product.name}`}
                  className="catalog-card-trigger"
                  onClick={() => onOpenProduct(product.id)}
                  type="button"
                >
                  <span aria-hidden="true" className="catalog-card-image-column">
                    <span className="catalog-card-image-slot">
                      {thumbnail ? (
                        <Image
                          alt=""
                          fill
                          loading={index === 0 ? 'eager' : 'lazy'}
                          sizes="72px"
                          src={thumbnail.url}
                          unoptimized={!thumbnail.optimized}
                        />
                      ) : (
                        <ImageIcon size={18} />
                      )}
                    </span>
                  </span>
                  <span className="catalog-card-content">
                    <span className="catalog-card-meta">
                      <span>ID {product.styleCode}</span>
                      <span className="catalog-state" data-level={level}>
                        {stockLabel}
                      </span>
                    </span>
                    <span className="catalog-card-title">
                      <strong>{product.name}</strong>
                      <ArrowRight aria-hidden="true" size={17} />
                    </span>
                    <span className="catalog-card-category">{product.category}</span>
                    <span className="catalog-card-tags" aria-label="Variant colors and sizes">
                      {colors.length ? (
                        colors.slice(0, 3).map((color) => (
                          <span className="catalog-tag" key={color}>
                            {color}
                          </span>
                        ))
                      ) : (
                        <span className="catalog-tag catalog-tag-muted">No colors</span>
                      )}
                      {sizes.slice(0, 4).map((size) => (
                        <span className="catalog-tag catalog-size-tag" key={size}>
                          {size}
                        </span>
                      ))}
                      {sizes.length > 4 && (
                        <span className="catalog-tag catalog-tag-muted">+{sizes.length - 4}</span>
                      )}
                    </span>
                    <span className="catalog-card-stats">
                      <span>
                        <small>Variants</small>
                        <strong>{productVariants.length}</strong>
                      </span>
                      <span>
                        <small>Available</small>
                        <strong className="tabular">{available}</strong>
                      </span>
                    </span>
                    <span className="catalog-card-stock">
                      <span className="stock-register" data-level={level}>
                        <span aria-hidden="true" className="stock-register-line" />
                        <span>{stockLabel}</span>
                      </span>
                      <span className="catalog-card-count">{productVariants.length} SKUs</span>
                    </span>
                    {matchingVariant && (
                      <span className="catalog-search-match">
                        Match: {matchingVariant.color} · {matchingVariant.size} ·{' '}
                        {matchingVariant.sku}
                      </span>
                    )}
                  </span>
                </button>
              </article>
            )
          })}
        </div>
      ) : (
        <Empty
          action={
            <button
              className="secondary-button"
              onClick={() => {
                onQueryChange('')
                setCategoryFilter('all')
                setStockFilter('all')
              }}
              type="button"
            >
              Clear search and filters
            </button>
          }
          body="Try another style, SKU, color, size, category, or stock state."
          title="No matching styles"
        />
      )}
    </section>
  )
}

function InventoryView({
  data,
  onAdjustStock,
  onQrStockIn,
  onQrStockOut,
  role,
}: {
  data: OperationsData
  onAdjustStock: () => void
  onQrStockIn: () => void
  onQrStockOut: () => void
  role: string
}) {
  const [view, setView] = useState<'By variant' | 'By product'>('By variant')
  const [qrMakerOpen, setQrMakerOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [stockFilter, setStockFilter] = useState('all')
  const needle = search.trim().toLowerCase()

  const variants = data.variants.map((variant) => ({
    id: variant.id,
    sku: variant.sku,
    product: variant.product,
    color: variant.color,
    size: variant.size,
    onHand: variant.stock,
    reserved: variant.reserved,
    available: variant.available,
    inbound: variant.inbound,
    reorderPoint: variant.reorderPoint,
  }))

  // The search filters both views: by SKU/product/size/color, or by product name.
  const stockFiltered = variants.filter((item) => {
    if (stockFilter === 'out') return item.onHand <= 0
    if (stockFilter === 'low') return item.onHand > 0 && item.available <= item.reorderPoint
    if (stockFilter === 'over') return item.onHand > item.reorderPoint * 3
    if (stockFilter === 'in') return item.onHand > 0
    return true
  })
  const filteredVariants = needle
    ? stockFiltered.filter((item) =>
        `${item.sku} ${item.product} ${item.color} ${item.size}`.toLowerCase().includes(needle),
      )
    : stockFiltered

  // Group the same filtered variants into product rows for "By product".
  const productRows = [...new Set(filteredVariants.map((item) => item.product))].map((product) => {
    const lines = filteredVariants.filter((item) => item.product === product)
    return {
      product,
      variants: lines.length,
      onHand: lines.reduce((sum, item) => sum + item.onHand, 0),
      available: lines.reduce((sum, item) => sum + item.available, 0),
      inbound: lines.reduce((sum, item) => sum + item.inbound, 0),
      low: lines.filter((item) => item.available <= item.reorderPoint).length,
    }
  })
  return (
    <div className="space-y-6">
      <section className="surface">
        <Toolbar>
          <Segmented
            options={['By variant', 'By product']}
            value={view}
            onChange={(next) => setView(next as 'By variant' | 'By product')}
          />
          <label className="relative block w-full max-w-xs">
            <Search
              aria-hidden="true"
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              size={16}
            />
            <input
              aria-label="Search inventory"
              className="search-field"
              placeholder="Search SKU, product, size, color…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <select
            aria-label="Filter by stock state"
            className="field max-w-40"
            onChange={(event) => setStockFilter(event.target.value)}
            value={stockFilter}
          >
            <option value="all">All stock</option>
            <option value="in">In stock</option>
            <option value="low">Low stock</option>
            <option value="out">Out of stock</option>
            <option value="over">Overstock</option>
          </select>
          <div className="flex gap-2">
            {['administrator', 'inventory', 'manager', 'production'].includes(role) && (
              <button className="primary-button" onClick={onQrStockIn} type="button">
                <QrCode size={15} /> Scan box QR
              </button>
            )}
            {['administrator', 'inventory', 'manager', 'production'].includes(role) && (
              <button className="secondary-button" onClick={onQrStockOut} type="button">
                <QrCode size={15} /> QR stock out
              </button>
            )}
            {['administrator', 'inventory', 'manager', 'production'].includes(role) && (
              <button className="secondary-button" onClick={() => setQrMakerOpen(true)} type="button">
                <QrCode size={15} /> QR maker
              </button>
            )}
            {['administrator', 'inventory', 'manager'].includes(role) && (
              <button className="secondary-button" onClick={onAdjustStock}>
                <SlidersHorizontal size={15} /> Adjust stock
              </button>
            )}
          </div>
        </Toolbar>
        {qrMakerOpen && (
          <FormModal onClose={() => setQrMakerOpen(false)} title="QR maker">
            <QrMaker data={data} />
          </FormModal>
        )}
        {view === 'By variant' ? (
          <Table
            columns={[
              'Variant',
              'Product',
              'On hand',
              'Reserved',
              'Available',
              'Inbound',
              'Reorder',
            ]}
            rows={filteredVariants.map((item) => [
              <div key="variant">
                <strong><SkuLink sku={item.sku} /></strong>
                <small>
                  {item.color} / {item.size}
                </small>
              </div>,
              item.product,
              item.onHand,
              item.reserved,
              <strong
                className={item.available <= item.reorderPoint ? 'text-amber-700' : ''}
                key="available"
              >
                {item.available}
              </strong>,
              item.inbound,
              item.reorderPoint,
            ])}
            empty={
              needle ? (
                <Empty
                  title="No matching variants"
                  body={`Nothing matches “${search}”. Try a SKU, product name, size, or color.`}
                />
              ) : (
                <Empty
                  title="No stock balances yet"
                  body="Add variants to products and receive inventory to populate stock."
                />
              )
            }
          />
        ) : (
          <Table
            columns={['Product', 'Variants', 'On hand', 'Available', 'Inbound', 'Low stock']}
            rows={productRows.map((item) => [
              <strong key="product">{item.product}</strong>,
              item.variants,
              item.onHand,
              item.available,
              item.inbound,
              item.low ? (
                <Status key="low" value={`${item.low} low`} />
              ) : (
                <Status key="ok" value="Healthy" />
              ),
            ])}
            empty={
              needle ? (
                <Empty
                  title="No matching products"
                  body={`Nothing matches “${search}”. Try a product name or SKU.`}
                />
              ) : (
                <Empty
                  title="No stock yet"
                  body="Add variants to products and receive inventory to populate stock."
                />
              )
            }
          />
        )}
      </section>
      <section className="surface">
        <SectionHeading
          subtitle="Sales, returns, adjustments, and receipts recorded in inventory_transactions"
          title="Stock movement history"
        />
        <Table
          columns={['Date', 'Variant', 'Event', 'Reference', 'Change', 'Balance']}
          rows={data.transactions.map((item) => [
            formatDate(item.date),
            <strong key="sku"><SkuLink sku={item.sku} /></strong>,
            <Status key="type" value={item.type} />,
            item.reference,
            <strong className={item.quantity > 0 ? 'text-emerald-700' : 'text-red-700'} key="qty">
              {item.quantity > 0 ? '+' : ''}
              {item.quantity}
            </strong>,
            item.balance,
          ])}
          empty={<Empty title="No movements yet" body="Stock events will appear here." />}
        />
      </section>
    </div>
  )
}

function MaterialsProductionView({ data }: { data: OperationsData }) {
  return (
    <div className="space-y-6">
      <section className="surface">
        <SectionHeading
          subtitle="Fabric, trims, and packaging available for production"
          title="Raw materials"
        />
        <Table
          columns={['Material', 'Type', 'On hand', 'Reserved', 'Available', 'Reorder at', 'Status']}
          rows={data.materials.map((item) => [
            <div key="material">
              <strong>{item.name}</strong>
              <small>{item.code}</small>
            </div>,
            human(item.type),
            `${item.onHand} ${human(item.unit)}`,
            item.reserved,
            item.available,
            item.reorderPoint,
            <Status
              key="status"
              value={item.available <= item.reorderPoint ? 'Low stock' : 'Healthy'}
            />,
          ])}
          empty={
            <Empty
              title="No data available"
              body="No materials have been recorded yet. Reload the page if this looks like a connection problem."
            />
          }
        />
      </section>
      <section className="surface">
        <SectionHeading subtitle="Open production work" title="Work orders" />
        <Empty
          title="No data available"
          body="No production work orders have been recorded yet. Reload the page if this looks like a connection problem."
        />
      </section>
    </div>
  )
}

function WarehousesView({ data }: { data: OperationsData }) {
  return (
    <div className="space-y-6">
      <section className="surface">
        <SectionHeading subtitle="Internal, partner, and returns locations" title="Locations" />
        <Empty
          title="No data available"
          body="No warehouse locations have been configured yet. Reload the page if this looks like a connection problem."
        />
      </section>
      <section className="surface">
        <SectionHeading
          subtitle="Source, destination, items, and handoff status"
          title="Stock transfers"
        />
        <Table
          columns={['Transfer', 'Route', 'Units', 'Shipped', 'Status', 'Next step']}
          rows={data.transfers.map((transfer) => [
            <strong key="number">{transfer.number}</strong>,
            `${transfer.source} → ${transfer.destination}`,
            transfer.itemCount,
            formatDate(transfer.shippedAt),
            <Status key="status" value={transfer.status} />,
            transfer.status === 'in-transit' ? 'Confirm receipt' : 'Prepare shipment',
          ])}
          empty={
            <Empty
              title="No transfers recorded"
              body="Transfers will appear here once location tracking is added."
            />
          }
        />
      </section>
    </div>
  )
}

function SalesReturnsView({
  data,
  onRecordSale,
  onReturn,
}: {
  data: OperationsData
  onRecordSale: () => void
  onReturn: (reference: string) => void
}) {
  const [viewSaleId, setViewSaleId] = useState('')
  const viewSale = data.sales.find((sale) => sale.id === viewSaleId)
  const returnedUnits = data.transactions
    .filter((item) => item.type === 'return')
    .reduce((sum, item) => sum + item.quantity, 0)
  return (
    <div className="space-y-6">
      <section className="surface">
        <Toolbar>
          <Segmented options={['All sales']} value="All sales" onChange={() => {}} />
          <button className="primary-button" onClick={onRecordSale}>
            <Plus size={15} /> Record sale
          </button>
        </Toolbar>
        <Table
          columns={['Order', 'Channel', 'Date', 'Items', 'Total', 'Order status', 'Sync', '']}
          rows={data.sales.map((sale) => [
            <strong key="order">{sale.reference}</strong>,
            sale.channel,
            formatDate(sale.date),
            sale.itemCount,
            money(sale.total),
            <Status key="status" value={sale.status} />,
            <Status key="sync" value={sale.syncStatus} />,
            <button
              className="text-action"
              key="view"
              onClick={() => setViewSaleId(sale.id)}
              type="button"
            >
              View
            </button>,
            <button className="text-action" key="return" onClick={() => onReturn(sale.reference)}>
              Process return
            </button>,
          ])}
          empty={
            <Empty
              title="No sales recorded yet"
              body="Use Record sale to book a completed order against live stock."
            />
          }
        />
      </section>
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="surface p-5">
          <h2 className="font-semibold text-slate-950">Return summary</h2>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            Returned units are recorded in the inventory ledger and increase the variant stock
            balance when they are restocked.
          </p>
          <div className="mt-5 space-y-3">
            <div className="flex items-center gap-3">
              <span className="grid size-8 place-items-center rounded-lg bg-slate-100 text-slate-600">
                <Undo2 size={14} />
              </span>
              <span className="flex-1 text-sm font-medium">Units returned</span>
              <strong className="tabular">{returnedUnits}</strong>
            </div>
          </div>
        </section>
        <section className="surface p-5">
          <h2 className="font-semibold text-slate-950">Sales recorded</h2>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            Every sale deducts stock from the exact variant and writes an audited inventory
            transaction you can trace in the stock movement history.
          </p>
          <div className="mt-5 flex items-center gap-3 rounded-lg bg-teal-50 p-3 text-sm text-teal-900">
            <ShoppingBag size={17} />
            {data.sales.length} orders · {data.sales.reduce((sum, sale) => sum + sale.itemCount, 0)}{' '}
            units sold
          </div>
        </section>
      </div>

      {viewSale && (
        <FormModal
          onClose={() => setViewSaleId('')}
          subtitle={`${viewSale.channel} · ${formatDate(viewSale.date)}`}
          title={`Sale ${viewSale.reference}`}
        >
          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-slate-500">Status</dt>
              <dd className="font-medium">{viewSale.status}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Items</dt>
              <dd className="font-medium">{viewSale.itemCount}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Total</dt>
              <dd className="font-medium">{money(viewSale.total)}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Sync</dt>
              <dd className="font-medium">{viewSale.syncStatus}</dd>
            </div>
          </dl>
          <div className="table-wrap mt-4">
            <table>
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Qty</th>
                  <th>Returned</th>
                  <th>Remaining</th>
                </tr>
              </thead>
              <tbody>
                {viewSale.items.map((item) => (
                  <tr key={item.id}>
                    <td><SkuLink sku={item.sku} /></td>
                    <td>{item.quantity}</td>
                    <td>{item.returnedQuantity}</td>
                    <td>{item.quantity - item.returnedQuantity}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex justify-end gap-2 pt-4">
            <button className="secondary-button" onClick={() => setViewSaleId('')} type="button">
              Close
            </button>
            <button
              className="primary-button"
              onClick={() => onReturn(viewSale.reference)}
              type="button"
            >
              Process return
            </button>
          </div>
        </FormModal>
      )}
    </div>
  )
}

function SuppliersView({
  data,
  onCreate,
  onCreateProduct,
  onEdit,
  onNotice,
  role,
}: {
  data: OperationsData
  onCreate: () => void
  onCreateProduct: (supplierId: string) => void
  onEdit: (supplier: OperationsData['suppliers'][number]) => void
  onNotice: (message: string) => void
  role: string
}) {
  const router = useRouter()
  const [selectedID, setSelectedID] = useState(data.suppliers[0]?.id ?? '')
  const [profileOpen, setProfileOpen] = useState(false)
  const [pendingSupplierId, setPendingSupplierId] = useState('')
  const [error, setError] = useState('')
  const selected = data.suppliers.find((item) => item.id === selectedID) ?? data.suppliers[0]
  const canManage = ['administrator', 'procurement', 'manager'].includes(role)
  const canDelete = ['administrator', 'manager'].includes(role)

  async function runAction(supplier: OperationsData['suppliers'][number], body: object) {
    if (pendingSupplierId) return
    setPendingSupplierId(supplier.id)
    setError('')
    try {
      const response = await fetch('/api/app/operations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const result = (await response.json()) as { error?: string }
      if (!response.ok) throw new Error(result.error ?? 'Unable to update this supplier.')
      onNotice(
        `${supplier.name} ${body && 'status' in body ? `marked ${String(body.status).toLowerCase()}` : 'deleted'}.`,
      )
      router.refresh()
    } catch (actionError) {
      setError(
        actionError instanceof Error ? actionError.message : 'Unable to update this supplier.',
      )
    } finally {
      setPendingSupplierId('')
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-6">
        <section className="surface">
          <SectionHeading
            subtitle="Supplier records stored in the purchasing database"
            title="Supplier directory"
          />
          <div className="flex items-center justify-between gap-4 border-b border-slate-100 px-5 py-3">
            <p className="text-sm text-slate-500">{data.suppliers.length} suppliers</p>
            {canManage && (
              <button className="secondary-button" onClick={onCreate} type="button">
                <Plus aria-hidden="true" size={15} />
                Add supplier
              </button>
            )}
          </div>
          {error && (
            <p className="form-error mx-5" role="alert">
              {error}
            </p>
          )}
          <Table
            columns={[
              'Supplier',
              'Contact person',
              'Contact details',
              'Lead time',
              'Open POs',
              'Status',
              ...(canManage ? ['Actions'] : []),
            ]}
            rows={data.suppliers.map((supplier) => [
              <button
                aria-current={supplier.id === selected?.id ? 'true' : undefined}
                className={`text-left ${supplier.id === selected?.id ? 'text-teal-700' : ''}`}
                key="supplier"
                onClick={() => {
                  setSelectedID(supplier.id)
                  setProfileOpen(true)
                }}
                type="button"
              >
                <strong>{supplier.name}</strong>
              </button>,
              supplier.contact ?? '—',
              supplier.phone,
              `${supplier.leadTime} days`,
              data.purchaseOrders.filter(
                (po) =>
                  po.supplier === supplier.name && !['received', 'rejected'].includes(po.status),
              ).length,
              <Status key="status" value={supplier.status} />,
              ...(canManage
                ? [
                    <div className="flex flex-wrap items-center gap-2" key="actions">
                      <button
                        aria-label={`Edit ${supplier.name}`}
                        className="icon-button"
                        disabled={pendingSupplierId === supplier.id}
                        onClick={() => onEdit(supplier)}
                        title="Edit"
                        type="button"
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        aria-busy={pendingSupplierId === supplier.id}
                        aria-label={`${supplier.status === 'Active' ? 'Deactivate' : 'Activate'} ${supplier.name}`}
                        className="icon-button"
                        disabled={pendingSupplierId === supplier.id}
                        onClick={() =>
                          void runAction(supplier, {
                            action: 'set-supplier-status',
                            supplierId: supplier.id,
                            status: supplier.status === 'Active' ? 'Inactive' : 'Active',
                          })
                        }
                        title={supplier.status === 'Active' ? 'Deactivate' : 'Activate'}
                        type="button"
                      >
                        {pendingSupplierId === supplier.id ? (
                          <LoaderCircle aria-hidden="true" className="animate-spin" size={15} />
                        ) : (
                          <Power size={15} />
                        )}
                      </button>
                      {canDelete && (
                        <button
                          aria-busy={pendingSupplierId === supplier.id}
                          aria-label={`Delete ${supplier.name}`}
                          className="icon-button text-red-600"
                          disabled={pendingSupplierId === supplier.id}
                          onClick={() => {
                            if (
                              window.confirm(
                                `Delete ${supplier.name}? Suppliers linked to purchase orders or products must be deactivated instead.`,
                              )
                            ) {
                              void runAction(supplier, {
                                action: 'delete-supplier',
                                supplierId: supplier.id,
                              })
                            }
                          }}
                          title="Delete"
                          type="button"
                        >
                          {pendingSupplierId === supplier.id ? (
                            <LoaderCircle aria-hidden="true" className="animate-spin" size={15} />
                          ) : (
                            <Trash2 size={15} />
                          )}
                        </button>
                      )}
                    </div>,
                  ]
                : []),
            ])}
            empty={
              <Empty title="No suppliers yet" body="Add the first supplier to manage purchasing." />
            }
          />
        </section>
      </div>
      {profileOpen && selected && (
        <FormModal
          onClose={() => setProfileOpen(false)}
          subtitle="Supplier profile"
          title={selected.name}
        >
          <dl className="space-y-4 text-sm">
            <Detail label="Lead time" value={`${selected.leadTime} days`} />
            <Detail label="Contact" value={selected.contact ?? '—'} />
            <Detail label="Contact details" value={selected.phone} />
            <Detail label="Status" value={selected.status} />
          </dl>
          <div className="mt-6">
            <SupplierCatalogPanel
              canManage={canManage}
              catalog={data.supplierProducts}
              key={selected.id}
              onCreateProduct={() => onCreateProduct(selected.id)}
              onNotice={onNotice}
              supplier={selected}
            />
          </div>
        </FormModal>
      )}
    </div>
  )
}

function PurchaseOrdersView({
  data,
  onNew,
  onReceive,
  role,
  onNotice,
}: {
  data: OperationsData
  onNew: () => void
  onReceive: (po: OperationsData['purchaseOrders'][number]) => void
  role: string
  onNotice: (message: string) => void
}) {
  const [selectedID, setSelectedID] = useState(data.purchaseOrders[0]?.id ?? '')
  const [poFilter, setPoFilter] = useState('All')
  const [poPage, setPoPage] = useState(1)
  const [pending, setPending] = useState(false)
  const [pendingDecision, setPendingDecision] = useState<string | null>(null)
  const pendingRef = useRef(false)
  const [error, setError] = useState('')
  const router = useRouter()
  const filteredPurchaseOrders = data.purchaseOrders.filter((po) =>
    poFilter === 'Approval'
      ? po.status === 'pending-approval'
      : poFilter === 'Inbound'
        ? ['approved', 'ordered', 'partially-received'].includes(po.status)
        : true,
  )
  const pageCount = Math.max(1, Math.ceil(filteredPurchaseOrders.length / 5))
  const currentPage = Math.min(poPage, pageCount)
  const visiblePurchaseOrders = filteredPurchaseOrders.slice((currentPage - 1) * 5, currentPage * 5)
  const selected =
    filteredPurchaseOrders.find((po) => po.id === selectedID) ?? filteredPurchaseOrders[0]
  const status = selected?.status ?? ''
  const manager = role === 'manager'
  const canReceive = ['administrator', 'inventory', 'manager'].includes(role)

  // Notification links jump here with #purchase-order-<id>; open that order.
  useEffect(() => {
    const id = window.location.hash.replace(/^#purchase-order-/, '')
    if (id && data.purchaseOrders.some((po) => po.id === id)) setSelectedID(id)
  }, [data.purchaseOrders])

  async function runDecision(action: string) {
    if (!selected || pendingRef.current) return
    pendingRef.current = true
    setPending(true)
    setPendingDecision(action)
    setError('')
    try {
      const response = await fetch('/api/app/operations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'purchase-order-decision',
          decision: action,
          purchaseOrderId: selected.id,
        }),
      })
      const result = (await response.json()) as { error?: string }
      if (!response.ok) throw new Error(result.error ?? 'Unable to update this order.')
      onNotice(`${selected.number} ${action === 'approve' ? 'approved' : `${action}ed`}.`)
      router.refresh()
    } catch (decisionError) {
      setError(decisionError instanceof Error ? decisionError.message : 'Unable to continue.')
    } finally {
      pendingRef.current = false
      setPending(false)
      setPendingDecision(null)
    }
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[.9fr_1.1fr]">
      <section className="surface self-start">
        <Toolbar>
          <Segmented
            options={['All', 'Approval', 'Inbound']}
            value={poFilter}
            onChange={(value) => {
              setPoFilter(value)
              setPoPage(1)
            }}
          />
          <button className="secondary-button" onClick={onNew}>
            <Plus size={15} /> New draft
          </button>
        </Toolbar>
        <div className="divide-y divide-slate-100">
          {visiblePurchaseOrders.map((po) => (
            <button
              className={`po-list-row ${selected?.id === po.id ? 'po-list-row-active' : ''}`}
              id={`purchase-order-${po.id}`}
              key={po.id}
              onClick={() => setSelectedID(po.id)}
              type="button"
            >
              <div className="min-w-0 flex-1 text-left">
                <strong>{po.number}</strong>
                <small>
                  {po.supplier} · created {formatDate(po.createdAt)}
                </small>
              </div>
              <div className="text-right">
                <Status value={po.status} />
                <small className="mt-1">{money(po.baseCost)}</small>
              </div>
            </button>
          ))}
          {!visiblePurchaseOrders.length && (
            <p className="px-5 py-5 text-sm text-slate-500">
              {data.purchaseOrders.length
                ? `No purchase orders in ${poFilter.toLowerCase()}.`
                : 'No purchase orders yet.'}
            </p>
          )}
        </div>
        {filteredPurchaseOrders.length > 0 && (
          <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3">
            <span className="text-xs text-slate-500">
              Page {currentPage} of {pageCount} · {filteredPurchaseOrders.length} orders
            </span>
            <div className="flex gap-2">
              <button
                className="secondary-button"
                disabled={currentPage <= 1}
                onClick={() => setPoPage(currentPage - 1)}
                type="button"
              >
                Previous
              </button>
              <button
                className="secondary-button"
                disabled={currentPage >= pageCount}
                onClick={() => setPoPage(currentPage + 1)}
                type="button"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </section>
      {selected && (
        <section className="surface">
          <div className="border-b border-slate-100 p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-semibold tracking-[-0.02em]">{selected.number}</h2>
                  <Status value={status} />
                </div>
                <p className="mt-1 text-sm text-slate-500">
                  {selected.supplier}
                  {selected.createdByName ? ` · drafted by ${selected.createdByName}` : ''}
                </p>
              </div>
              {['procurement', 'manager'].includes(role) && status === 'approved' && (
                <button
                  className="secondary-button"
                  disabled={pending}
                  onClick={() => runDecision('order')}
                >
                  {pendingDecision === 'order' ? (
                    <LoaderCircle aria-hidden="true" className="animate-spin" size={15} />
                  ) : (
                    <Truck size={15} />
                  )}
                  {pendingDecision === 'order' ? 'Marking ordered…' : 'Mark as ordered'}
                </button>
              )}
              {canReceive && ['ordered', 'partially-received'].includes(status) && (
                <button className="primary-button" onClick={() => onReceive(selected)}>
                  <PackageCheck size={15} /> Receive stock
                </button>
              )}
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-1">
              {[
                'draft',
                'pending-approval',
                'approved',
                'ordered',
                'partially-received',
                'received',
              ].map((step, index, all) => (
                <div className="flex items-center" key={step}>
                  <span className={`po-step ${step === status ? 'po-step-active' : ''}`}>
                    {human(step)}
                  </span>
                  {index < all.length - 1 && (
                    <ArrowRight className="mx-1 text-slate-300" size={13} />
                  )}
                </div>
              ))}
            </div>
          </div>
          <Table
            columns={['Variant', 'Ordered', 'Received', 'Outstanding', 'Unit cost', 'Line total']}
            pageSize={5}
            rows={selected.items.map((item) => [
              <strong key="variant">{item.variant}</strong>,
              item.ordered,
              item.received,
              item.outstanding,
              money(item.unitCost),
              money(item.ordered * item.unitCost),
            ])}
            empty={<Empty title="No line items" body="This draft has no items attached yet." />}
          />
          <div className="border-t border-slate-100 p-5">
            <h3 className="text-sm font-semibold">Approval flow</h3>
            <div className="mt-3 flex gap-3 text-xs text-slate-500">
              <span className="grid size-7 place-items-center rounded-full bg-emerald-50 text-emerald-700">
                <Check size={13} />
              </span>
              <p className="leading-5">
                {selected.createdByName ? `Draft prepared by ${selected.createdByName}. ` : ''}
                {status === 'pending-approval'
                  ? 'A manager decision is required before ordering.'
                  : `Current status: ${human(status)}.`}
              </p>
            </div>
            {error && <p className="form-error">{error}</p>}
            {manager && status === 'draft' && (
              <div className="mt-5 flex justify-end">
                <button
                  className="primary-button"
                  disabled={pending}
                  onClick={() => runDecision('submit')}
                >
                  {pendingDecision === 'submit' ? (
                    <LoaderCircle aria-hidden="true" className="animate-spin" size={15} />
                  ) : (
                    <Send size={15} />
                  )}
                  {pendingDecision === 'submit' ? 'Submitting…' : 'Submit for approval'}
                </button>
              </div>
            )}
            {manager && status === 'pending-approval' && (
              <div className="mt-5 flex justify-end gap-2">
                <button
                  className="secondary-button text-red-700"
                  disabled={pending}
                  onClick={() => runDecision('reject')}
                >
                  {pendingDecision === 'reject' ? (
                    <LoaderCircle aria-hidden="true" className="animate-spin" size={15} />
                  ) : (
                    <X size={15} />
                  )}
                  {pendingDecision === 'reject' ? 'Rejecting…' : 'Reject'}
                </button>
                <button
                  className="primary-button"
                  disabled={pending}
                  onClick={() => runDecision('approve')}
                >
                  {pendingDecision === 'approve' ? (
                    <LoaderCircle aria-hidden="true" className="animate-spin" size={15} />
                  ) : (
                    <Check size={15} />
                  )}
                  {pendingDecision === 'approve' ? 'Approving…' : 'Approve order'}
                </button>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  )
}

function PlanningView({
  data,
  onDraftPO,
}: {
  data: OperationsData
  onDraftPO: (sku: string) => void
}) {
  const router = useRouter()
  const [planOpen, setPlanOpen] = useState(false)
  const [planName, setPlanName] = useState('')
  const [planStart, setPlanStart] = useState('')
  const [planEnd, setPlanEnd] = useState('')
  const [planNotes, setPlanNotes] = useState('')
  const [planLines, setPlanLines] = useState<
    { variantId: string; plannedQuantity: number }[]
  >([])
  const [planVariantId, setPlanVariantId] = useState(data.variants[0]?.id ?? '')
  const [planQty, setPlanQty] = useState(1)
  const [planError, setPlanError] = useState('')
  const [planPending, setPlanPending] = useState(false)

  async function savePlan() {
    if (planPending) return
    setPlanPending(true)
    setPlanError('')
    try {
      const response = await fetch('/api/app/operations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create-plan',
          planName,
          periodStart: planStart || undefined,
          periodEnd: planEnd || undefined,
          notes: planNotes,
          items: planLines,
        }),
      })
      const body = (await response.json()) as { error?: string }
      if (!response.ok) throw new Error(body.error ?? 'Unable to create this plan.')
      setPlanOpen(false)
      setPlanName('')
      setPlanStart('')
      setPlanEnd('')
      setPlanNotes('')
      setPlanLines([])
      router.refresh()
    } catch (planSaveError) {
      setPlanError(planSaveError instanceof Error ? planSaveError.message : 'Unable to create this plan.')
    } finally {
      setPlanPending(false)
    }
  }

  async function deletePlan(id: string) {
    if (planPending) return
    setPlanPending(true)
    setPlanError('')
    try {
      const response = await fetch('/api/app/operations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete-plan', planId: id }),
      })
      if (!response.ok) {
        const body = (await response.json()) as { error?: string }
        throw new Error(body.error ?? 'Unable to delete this plan.')
      }
      router.refresh()
    } catch (planDeleteError) {
      setPlanError(planDeleteError instanceof Error ? planDeleteError.message : 'Unable to delete this plan.')
    } finally {
      setPlanPending(false)
    }
  }

  return (
    <div className="space-y-6">
      <section className="surface p-5">
        <div className="section-heading">
          <div>
            <h2>Replenishment plans</h2>
            <p>Group reorder decisions into a plan you can act on later.</p>
          </div>
          <button className="primary-button" onClick={() => setPlanOpen(true)} type="button">
            <Plus size={15} /> Create plan
          </button>
        </div>
        {planError && <p className="form-error">{planError}</p>}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Plan</th>
                <th>Period</th>
                <th>Items</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.plans.map((plan) => (
                <tr key={plan.id}>
                  <td>
                    <strong>{plan.name}</strong>
                    <small>{plan.notes ?? ''}</small>
                  </td>
                  <td>
                    {plan.periodStart ?? '—'} → {plan.periodEnd ?? '—'}
                  </td>
                  <td>
                    {plan.items.length} · {plan.items.reduce((sum, item) => sum + item.plannedQuantity, 0)} units
                  </td>
                  <td>
                    <span className="status status-neutral">{plan.status}</span>
                  </td>
                  <td>
                    <button
                      className="text-action"
                      disabled={planPending}
                      onClick={() => void deletePlan(plan.id)}
                      type="button"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
              {!data.plans.length && (
                <tr>
                  <td colSpan={5}>No plans yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      <section className="surface">
        <Toolbar>
          <Segmented options={['All variants']} value="All variants" onChange={() => {}} />
        </Toolbar>
        <Table
          columns={[
            'Style / Variant',
            'On hand',
            'Inbound',
            '30-day sales',
            'Remaining',
            'Suggested reorder',
            '',
          ]}
          rows={data.variants.map((item) => {
            const recentSales = item.recentSales
            const remaining = item.stock + item.inbound - recentSales
            const suggested = Math.max(
              0,
              item.reorderPoint + item.safetyStock + recentSales - item.stock - item.inbound,
            )
            return [
              <div key="style">
                <strong>{item.product}</strong>
                <small><SkuLink sku={item.sku} /></small>
              </div>,
              item.stock,
              item.inbound,
              recentSales,
              remaining,
              <strong className={suggested > 0 ? 'text-amber-700' : ''} key="suggested">
                {suggested}
              </strong>,
              <button
                className="text-action"
                key="draft"
                onClick={() => onDraftPO(item.sku)}
                type="button"
              >
                Review
              </button>,
            ]
          })}
          empty={
            <Empty
              title="No variants to plan for"
              body="Add product variants and record sales to see reorder suggestions."
            />
          }
        />
      </section>
      <section className="surface p-5">
        <div className="flex items-start gap-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-sky-50 text-sky-700">
            <BarChart3 size={18} />
          </span>
          <div>
            <h2 className="font-semibold">Visible planning assumptions</h2>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">
              Suggestions use the last 30 days of recorded sales, each variant's reorder point and
              safety stock, current stock on hand, and inbound purchase-order quantities. They are
              directional planning aids — not certain predictions — and never create or send an
              order automatically.
            </p>
          </div>
        </div>
      </section>

      {planOpen && (
        <FormModal
          onClose={() => setPlanOpen(false)}
          subtitle="Group reorder decisions into one plan"
          title="Create plan"
        >
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault()
              void savePlan()
            }}
          >
            {planError && <p className="form-error">{planError}</p>}
            <label>
              <span className="form-label">Plan name</span>
              <input
                className="field"
                onChange={(event) => setPlanName(event.target.value)}
                required
                value={planName}
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label>
                <span className="form-label">Period start</span>
                <input
                  className="field"
                  onChange={(event) => setPlanStart(event.target.value)}
                  type="date"
                  value={planStart}
                />
              </label>
              <label>
                <span className="form-label">Period end</span>
                <input
                  className="field"
                  onChange={(event) => setPlanEnd(event.target.value)}
                  type="date"
                  value={planEnd}
                />
              </label>
            </div>
            <label>
              <span className="form-label">Notes</span>
              <input
                className="field"
                onChange={(event) => setPlanNotes(event.target.value)}
                value={planNotes}
              />
            </label>
            <div>
              <span className="form-label">Items</span>
              <div className="flex flex-wrap gap-2">
                <select
                  className="field max-w-xs"
                  onChange={(event) => setPlanVariantId(event.target.value)}
                  value={planVariantId}
                >
                  {data.variants.map((variant) => (
                    <option key={variant.id} value={variant.id}>
                      {variant.sku} — {variant.product}
                    </option>
                  ))}
                </select>
                <input
                  className="field max-w-24"
                  min={1}
                  onChange={(event) => setPlanQty(Number(event.target.value))}
                  type="number"
                  value={planQty}
                />
                <button
                  className="secondary-button"
                  onClick={() => {
                    if (!planVariantId || planQty < 1) return
                    setPlanLines((lines) => [
                      ...lines.filter((line) => line.variantId !== planVariantId),
                      { variantId: planVariantId, plannedQuantity: planQty },
                    ])
                  }}
                  type="button"
                >
                  Add item
                </button>
              </div>
              {planLines.length > 0 && (
                <ul className="mt-2 space-y-1 text-sm text-slate-600">
                  {planLines.map((line) => {
                    const variant = data.variants.find((item) => item.id === line.variantId)
                    return (
                      <li key={line.variantId}>
                        {variant?.sku ?? line.variantId} × {line.plannedQuantity}
                        <button
                          className="text-action ml-2"
                          onClick={() =>
                            setPlanLines((lines) =>
                              lines.filter((item) => item.variantId !== line.variantId),
                            )
                          }
                          type="button"
                        >
                          Remove
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button className="secondary-button" onClick={() => setPlanOpen(false)} type="button">
                Cancel
              </button>
              <button className="primary-button" disabled={planPending} type="submit">
                Create plan
              </button>
            </div>
          </form>
        </FormModal>
      )}
    </div>
  )
}

const escapeHtml = (value: string) =>
  value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

function downloadFile(name: string, mime: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}

function exportReportTable(format: 'csv' | 'excel' | 'word') {
  const table = document.querySelector<HTMLTableElement>('#report-export-area table')
  if (!table) return
  const matrix = Array.from(table.querySelectorAll('tr')).map((row) =>
    Array.from(row.querySelectorAll('th,td')).map((cell) =>
      (cell as HTMLElement).innerText.replace(/\s+/g, ' ').trim(),
    ),
  )
  if (format === 'csv') {
    const csv = matrix
      .map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(','))
      .join('\n')
    downloadFile('threadline-report.csv', 'text/csv;charset=utf-8', csv)
    return
  }
  const tableHtml = `<table border="1">${matrix
    .map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`)
    .join('')}</table>`
  if (format === 'excel') {
    downloadFile('threadline-report.xls', 'application/vnd.ms-excel', tableHtml)
  } else {
    downloadFile(
      'threadline-report.doc',
      'application/msword',
      `<html><body>${tableHtml}</body></html>`,
    )
  }
}

function ReportsView({ data }: { data: OperationsData }) {
  const [active, setActive] = useState<string | null>(null)
  const lowVariants = data.variants.filter((variant) => variant.available <= variant.reorderPoint)

  const reports: Array<{
    id: string
    title: string
    detail: string
    group: string
    count: number
  }> = [
    {
      id: 'stock-by-variant',
      title: 'Stock by variant',
      detail: 'On hand, available, inbound, and reorder quantities',
      group: 'Inventory',
      count: data.variants.length,
    },
    {
      id: 'broken-size-runs',
      title: 'Broken size runs',
      detail: 'Variants at or below their reorder point, grouped by style',
      group: 'Merchandising',
      count: new Set(lowVariants.map((variant) => variant.productId)).size,
    },
    {
      id: 'sales-by-channel',
      title: 'Sales by channel',
      detail: 'Recorded sales grouped by sales channel',
      group: 'Sales',
      count: data.sales.length,
    },
    {
      id: 'stock-movements',
      title: 'Stock movements',
      detail: 'Adjustments, receipts, sales, cancellations, and returns',
      group: 'Inventory',
      count: data.transactions.length,
    },
    {
      id: 'supplier-performance',
      title: 'Supplier performance',
      detail: 'Contacts, lead times, and open order counts',
      group: 'Procurement',
      count: data.suppliers.length,
    },
    {
      id: 'purchase-orders',
      title: 'Purchase orders',
      detail: 'Value, approval status, and outstanding units',
      group: 'Procurement',
      count: data.purchaseOrders.length,
    },
    {
      id: 'returns',
      title: 'Returns',
      detail: 'Returned units recorded in the inventory ledger',
      group: 'Sales',
      count: data.transactions.filter((item) => item.type === 'return').length,
    },
    {
      id: 'returns-by-condition',
      title: 'Returns by condition',
      detail: 'Customer returns grouped by reported condition',
      group: 'Sales',
      count: data.customerReturns.length,
    },
    {
      id: 'goods-receipts',
      title: 'Goods receipts',
      detail: 'Receipts recorded against purchase orders',
      group: 'Procurement',
      count: data.receipts.length,
    },
  ]

  if (active) {
    const report = reports.find((item) => item.id === active)
    if (!report) return null
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center gap-2">
          <button className="secondary-button" onClick={() => setActive(null)} type="button">
            ‹ All reports
          </button>
          <button className="secondary-button" onClick={() => exportReportTable('csv')} type="button">
            Export CSV
          </button>
          <button
            className="secondary-button"
            onClick={() => exportReportTable('excel')}
            type="button"
          >
            Export Excel
          </button>
          <button className="secondary-button" onClick={() => exportReportTable('word')} type="button">
            Export Word
          </button>
        </div>
        <section className="surface" id="report-export-area">
          <SectionHeading
            action={<Status value={report.group} />}
            subtitle={report.detail}
            title={report.title}
          />
          {report.id === 'stock-by-variant' && (
            <Table
              columns={['Variant', 'Product', 'On hand', 'Available', 'Inbound', 'Reorder at']}
              rows={data.variants.map((variant) => [
                <div key="sku">
                  <strong><SkuLink sku={variant.sku} /></strong>
                  <small>
                    {variant.color} / {variant.size}
                  </small>
                </div>,
                variant.product,
                variant.stock,
                variant.available,
                variant.inbound,
                variant.reorderPoint,
              ])}
              empty={<Empty title="No variants yet" body="Add variants to populate this report." />}
            />
          )}
          {report.id === 'broken-size-runs' && (
            <Table
              columns={['Style', 'Recorded sales', 'Available', 'Reorder at', 'Short by']}
              rows={lowVariants
                .sort((a, b) => a.available - b.available)
                .map((variant) => [
                  variant.product,
                  <strong className="tabular" key="recorded">
                    {variant.recentSales}
                  </strong>,
                  variant.available,
                  variant.reorderPoint,
                  <strong className="text-red-700" key="short">
                    {variant.reorderPoint - variant.available}
                  </strong>,
                ])}
              empty={
                <Empty
                  title="No broken size runs"
                  body="Every variant is above its reorder point."
                />
              }
            />
          )}
          {report.id === 'sales-by-channel' && <SalesByChannelReport sales={data.sales} />}
          {report.id === 'stock-movements' && (
            <Table
              columns={['Date', 'Variant', 'Event', 'Change', 'Balance', 'Reference']}
              rows={data.transactions.map((item) => [
                formatDate(item.date),
                <strong key="sku"><SkuLink sku={item.sku} /></strong>,
                <Status key="type" value={item.type} />,
                <strong
                  className={item.quantity > 0 ? 'text-emerald-700' : 'text-red-700'}
                  key="qty"
                >
                  {item.quantity > 0 ? '+' : ''}
                  {item.quantity}
                </strong>,
                item.balance,
                item.reference || item.reason,
              ])}
              empty={<Empty title="No movements yet" body="Stock events will appear here." />}
            />
          )}
          {report.id === 'supplier-performance' && (
            <Table
              columns={[
                'Supplier',
                'Contact',
                'Contact details',
                'Lead time',
                'Open POs',
                'Outstanding units',
              ]}
              rows={data.suppliers.map((supplier) => {
                const open = data.purchaseOrders.filter(
                  (po) => po.supplier === supplier.name && !['received'].includes(po.status),
                )
                return [
                  <div key="supplier">
                    <strong>{supplier.name}</strong>
                    <small>{supplier.contact}</small>
                  </div>,
                  supplier.contact,
                  supplier.phone,
                  `${supplier.leadTime} days`,
                  open.length,
                  open.reduce(
                    (sum, po) => sum + po.items.reduce((acc, item) => acc + item.outstanding, 0),
                    0,
                  ),
                ]
              })}
              empty={
                <Empty title="No suppliers yet" body="Add suppliers to populate this report." />
              }
            />
          )}
          {report.id === 'purchase-orders' && (
            <Table
              columns={['PO', 'Supplier', 'Status', 'Created', 'Value', 'Outstanding units']}
              rows={data.purchaseOrders.map((po) => [
                <strong key="po">{po.number}</strong>,
                po.supplier,
                <Status key="status" value={po.status} />,
                formatDate(po.createdAt),
                money(po.baseCost),
                po.items.reduce((sum, item) => sum + item.outstanding, 0),
              ])}
              empty={
                <Empty title="No purchase orders yet" body="Draft a PO to populate this report." />
              }
            />
          )}
          {report.id === 'returns' && (
            <Table
              columns={['Date', 'Variant', 'Units returned', 'Reason', 'Reference']}
              rows={data.transactions
                .filter((item) => item.type === 'return')
                .map((item) => [
                  formatDate(item.date),
                  <strong key="sku"><SkuLink sku={item.sku} /></strong>,
                  item.quantity,
                  item.reason || 'Product return',
                  item.reference,
                ])}
              empty={
                <Empty title="No returns recorded" body="Processed returns will appear here." />
              }
            />
          )}
          {report.id === 'returns-by-condition' &&
            (() => {
              const groups = new Map<string, { count: number; requested: number; approved: number }>()
              for (const entry of data.customerReturns) {
                const key = entry.condition || 'other'
                const group = groups.get(key) ?? { count: 0, requested: 0, approved: 0 }
                group.count += 1
                group.requested += entry.items.reduce((sum, line) => sum + line.quantityRequested, 0)
                group.approved += entry.items.reduce((sum, line) => sum + line.quantityApproved, 0)
                groups.set(key, group)
              }
              return (
                <Table
                  columns={['Condition', 'Returns', 'Units requested', 'Units approved']}
                  rows={[...groups.entries()].map(([condition, value]) => [
                    <strong key="condition">{human(condition)}</strong>,
                    value.count,
                    value.requested,
                    value.approved,
                  ])}
                  empty={
                    <Empty
                      title="No customer returns"
                      body="Returns will appear here once recorded."
                    />
                  }
                />
              )
            })()}
          {report.id === 'goods-receipts' && (
            <Table
              columns={['Receipt', 'Purchase order', 'Units received', 'Received at']}
              rows={data.receipts.map((receipt) => [
                <strong key="receipt">{receipt.number}</strong>,
                receipt.po,
                receipt.quantity,
                formatDate(receipt.receivedAt),
              ])}
              empty={
                <Empty
                  title="No receipts recorded"
                  body="Receipts recorded against purchase orders will appear here."
                />
              }
            />
          )}
        </section>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <section className="surface">
        <SectionHeading
          subtitle="Revenue and units over time from recorded sales"
          title="Sales performance"
        />
        <SalesPerformanceCharts data={data.salesAnalytics} />
      </section>
      <div className="grid gap-3 md:grid-cols-2">
        {reports.map((report) => (
          <button
            className="report-row report-row-clickable"
            key={report.id}
            onClick={() => setActive(report.id)}
            type="button"
          >
            <span className="report-icon">
              <FileBarChart size={18} />
            </span>
            <span className="min-w-0 flex-1 text-left">
              <strong>{report.title}</strong>
              <small>{report.detail}</small>
            </span>
            <span className="text-right">
              <Status value={report.group} />
              <small className="mt-2 block">{report.count}</small>
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}

function SalesByChannelReport({ sales }: { sales: OperationsData['sales'] }) {
  const byChannel = new Map<string, { orders: number; units: number; revenue: number }>()
  for (const sale of sales) {
    const entry = byChannel.get(sale.channel) ?? { orders: 0, units: 0, revenue: 0 }
    entry.orders += 1
    entry.units += sale.itemCount
    entry.revenue += sale.total
    byChannel.set(sale.channel, entry)
  }
  const totalRevenue = [...byChannel.values()].reduce((sum, entry) => sum + entry.revenue, 0)
  return (
    <Table
      columns={['Channel', 'Orders', 'Units', 'Revenue', 'Share']}
      rows={[...byChannel.entries()]
        .sort((a, b) => b[1].revenue - a[1].revenue)
        .map(([channel, entry]) => [
          <strong key="channel">{channel}</strong>,
          entry.orders,
          entry.units,
          money(entry.revenue),
          `${totalRevenue ? Math.round((entry.revenue / totalRevenue) * 100) : 0}%`,
        ])}
      empty={<Empty title="No sales recorded yet" body="Record a sale to populate this report." />}
    />
  )
}

function IntegrationsView({ data }: { data: OperationsData }) {
  return (
    <div className="space-y-6">
      <div className="prototype-warning">
        <AlertTriangle aria-hidden="true" size={18} />
        <div>
          <strong>No integrations connected</strong>
          <p>
            External platforms (e-commerce, marketplaces, accounting) are not connected yet. The
            database is the single source of truth for now.
          </p>
        </div>
      </div>
      <section className="surface">
        <SectionHeading subtitle="Connection states will appear here" title="Connected services" />
        {data.integrations.length ? (
          <div className="integration-grid">
            {data.integrations.map((integration) => (
              <section className="integration-card" key={integration.id}>
                <div className="flex items-start justify-between gap-3">
                  <span className="integration-logo">
                    {integration.name.slice(0, 2).toUpperCase()}
                  </span>
                  <Status value={integration.status} />
                </div>
                <h2>{integration.name}</h2>
                <p>{human(integration.category)}</p>
              </section>
            ))}
          </div>
        ) : (
          <Empty
            title="No integrations configured"
            body="Connect e-commerce, marketplace, or accounting services when you're ready."
          />
        )}
      </section>
    </div>
  )
}

function UsersView({
  data,
  onCreate,
  onEdit,
}: {
  data: OperationsData
  onCreate: () => void
  onEdit: (target: OperationsData['users'][number]) => void
}) {
  const router = useRouter()
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [pendingAction, setPendingAction] = useState<'status' | 'delete' | null>(null)
  const [error, setError] = useState('')

  async function runStatusToggle(target: OperationsData['users'][number]) {
    if (pendingId !== null) return
    const nextStatus = target.status === 'Active' ? 'Inactive' : 'Active'
    const action = nextStatus === 'Inactive' ? 'deactivate' : 'reactivate'
    setPendingId(target.id)
    setPendingAction('status')
    setError('')
    try {
      const response = await fetch('/api/app/operations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'update-user', userId: target.id, status: nextStatus }),
      })
      const result = (await response.json()) as { error?: string }
      if (!response.ok) throw new Error(result.error ?? `Unable to ${action} this account.`)
      router.refresh()
    } catch (toggleError) {
      setError(toggleError instanceof Error ? toggleError.message : 'Unable to continue.')
    } finally {
      setPendingId(null)
      setPendingAction(null)
    }
  }

  async function removeUser(target: OperationsData['users'][number]) {
    if (pendingId !== null) return
    if (
      !window.confirm(
        `Permanently delete ${target.name}'s account (${target.email})? The Supabase Auth login is removed too.`,
      )
    ) {
      return
    }
    setPendingId(target.id)
    setPendingAction('delete')
    setError('')
    try {
      const response = await fetch('/api/app/operations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete-user', userId: target.id }),
      })
      const result = (await response.json()) as { error?: string }
      if (!response.ok) throw new Error(result.error ?? 'Unable to delete this account.')
      router.refresh()
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Unable to continue.')
    } finally {
      setPendingId(null)
      setPendingAction(null)
    }
  }

  return (
    <section className="surface">
      <Toolbar>
        <Segmented options={['All accounts']} value="All accounts" onChange={() => {}} />
        <button className="primary-button" onClick={onCreate} type="button">
          <Plus size={15} /> Add account
        </button>
      </Toolbar>
      {error && <p className="form-error mx-5">{error}</p>}
      <Table
        columns={['Staff member', 'Role', 'Status', 'Actions']}
        rows={data.users.map((user) => [
          <div key="user">
            <strong>{user.name}</strong>
            <small>{user.email}</small>
          </div>,
          (roleLabels as Record<string,string>)[user.role] ?? human(user.role),
          <Status key="status" value={user.status} />,
          <div className="flex flex-wrap gap-2" key="actions">
            <button
              className={`text-action ${user.status === 'Active' ? 'text-amber-700' : ''}`}
              disabled={pendingId !== null}
              onClick={() => runStatusToggle(user)}
              type="button"
            >
              {pendingId === user.id && pendingAction === 'status' ? (
                <LoaderCircle aria-hidden="true" className="animate-spin" size={14} />
              ) : null}
              {pendingId === user.id && pendingAction === 'status'
                ? user.status === 'Active'
                  ? 'Deactivating…'
                  : 'Activating…'
                : user.status === 'Active'
                  ? 'Deactivate'
                  : 'Activate'}
            </button>
            <button
              className="text-action"
              disabled={pendingId !== null}
              onClick={() => onEdit(user)}
              type="button"
            >
              Edit
            </button>
            <button
              className="text-action text-red-700"
              disabled={pendingId !== null}
              onClick={() => removeUser(user)}
              type="button"
            >
              {pendingId === user.id && pendingAction === 'delete' ? (
                <LoaderCircle aria-hidden="true" className="animate-spin" size={14} />
              ) : null}
              {pendingId === user.id && pendingAction === 'delete' ? 'Deleting…' : 'Delete'}
            </button>
          </div>,
        ])}
        empty={
          <Empty
            title="No staff accounts"
            body="Create the first account so teammates can sign in."
          />
        }
      />
      <p className="px-5 pb-5 text-xs leading-5 text-slate-500">
        Inactive accounts cannot sign in: their login is rejected while they remain deactivated.
        Your own account cannot be deactivated or deleted from here while you are signed in.
      </p>
    </section>
  )
}

function ScannerView({
  data,
  onComplete,
  role,
}: {
  data: OperationsData
  onComplete: (message: string) => void
  role: string
}) {
  return (
    <section className="surface p-5">
      <InventoryActionPanel data={data} mode="qr-stock-in" onComplete={onComplete} role={role} />
    </section>
  )
}

function Metric({
  label,
  value,
  detail,
  alert,
}: {
  label: string
  value: number
  detail: string
  alert?: boolean
}) {
  return (
    <div className="metric">
      <p>{label}</p>
      <strong className={`tabular ${alert ? 'text-amber-600' : ''}`}>{value}</strong>
      <span>{detail}</span>
    </div>
  )
}

function SectionHeading({
  title,
  subtitle,
  action,
}: {
  title: string
  subtitle: string
  action?: React.ReactNode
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

function Toolbar({ children }: { children: React.ReactNode }) {
  return <div className="toolbar">{children}</div>
}

function Table({
  columns,
  rows,
  empty,
  pageSize = 10,
}: {
  columns: string[]
  rows: React.ReactNode[][]
  empty?: React.ReactNode
  /** Rows per page. All tables are capped at 10 rows by default. */
  pageSize?: number
}) {
  const [page, setPage] = useState(1)
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize))
  // Keep the page in range when the row count shrinks (filters, deletes…).
  const currentPage = Math.min(page, pageCount)
  if (currentPage !== page) {
    setPage(currentPage)
  }
  const visible = rows.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  if (!rows.length && empty) return empty
  return (
    <div className="table-block">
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
            {visible.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {row.map((cell, cellIndex) => (
                  <td key={cellIndex}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pageCount > 1 && (
        <div className="table-pager">
          <button
            className="pager-button"
            disabled={currentPage <= 1}
            onClick={() => setPage(currentPage - 1)}
            type="button"
          >
            ‹ Prev
          </button>
          <span className="pager-status">
            Page {currentPage} of {pageCount} · {rows.length} rows
          </span>
          <button
            className="pager-button"
            disabled={currentPage >= pageCount}
            onClick={() => setPage(currentPage + 1)}
            type="button"
          >
            Next ›
          </button>
        </div>
      )}
    </div>
  )
}

function DataList({
  title,
  subtitle,
  rows,
  empty,
  action,
}: {
  title: string
  subtitle: string
  rows: Array<{ title: string; detail: string; end?: string; node?: React.ReactNode }>
  empty: string
  action?: React.ReactNode
}) {
  return (
    <section className="surface">
      <SectionHeading action={action} subtitle={subtitle} title={title} />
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

function Segmented({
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

function Drawer({
  title,
  subtitle,
  children,
  onClose,
  compact,
  centered,
}: {
  title: string
  subtitle: string
  children: React.ReactNode
  onClose: () => void
  compact?: boolean
  centered?: boolean
}) {
  const dialogRef = useRef<HTMLElement>(null)
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const inertNodes = [
      document.querySelector('[data-app-sidebar]'),
      document.querySelector('[data-app-content]'),
    ].filter(Boolean) as HTMLElement[]
    inertNodes.forEach((node) => node.setAttribute('inert', ''))
    const dialog = dialogRef.current
    const focusable = dialog?.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href]',
    )
    focusable?.[0]?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
      if (event.key === 'Tab' && focusable?.length) {
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      inertNodes.forEach((node) => node.removeAttribute('inert'))
      previous?.focus()
    }
  }, [onClose])
  return (
    <div
      className={centered ? 'fixed inset-0 z-50 grid place-items-center p-4' : 'drawer-layer'}
      role="presentation"
    >
      <button
        aria-label="Close panel"
        className={centered ? 'absolute inset-0 bg-slate-950/40' : 'drawer-scrim'}
        onClick={onClose}
      />
      <section
        aria-label={title}
        aria-modal="true"
        className={
          centered
            ? 'relative flex max-h-[90vh] w-full max-w-[720px] flex-col overflow-hidden rounded-2xl bg-white shadow-xl'
            : `drawer ${compact ? 'drawer-compact' : ''}`
        }
        ref={dialogRef}
        role="dialog"
      >
        <header className="drawer-header">
          <div>
            <h2>{title}</h2>
            <p>{subtitle}</p>
          </div>
          <button aria-label="Close panel" className="icon-button" onClick={onClose}>
            <X size={18} />
          </button>
        </header>
        <div className="drawer-body">{children}</div>
      </section>
    </div>
  )
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-slate-400">{label}</dt>
      <dd className="mt-1 font-medium text-slate-800">{value}</dd>
    </div>
  )
}

function ChartLegend({ color, label, value }: { color: string; label: string; value: number }) {
  return (
    <div className="flex items-center gap-3">
      <span className={`size-2.5 rounded-full ${color}`} />
      <span className="flex-1 text-sm text-slate-600">{label}</span>
      <strong className="tabular">{value}</strong>
    </div>
  )
}

/** Line graph of total units on hand for the last 30 days (from the ledger). */
type StockPoint = { date: string; onHand: number; inbound: number; reserved: number }

const stockSeries = [
  { key: 'onHand' as const, label: 'On hand', color: 'var(--ops-accent)' },
  { key: 'inbound' as const, label: 'Inbound', color: '#38bdf8' },
  { key: 'reserved' as const, label: 'Reserved', color: '#f59e0b' },
]

function StockTimelineChart({
  timeline,
  fallback,
}: {
  timeline: StockPoint[]
  fallback?: { inbound?: number | null; reserved?: number | null }
}) {
  const [series, setSeries] = useState<'all' | 'onHand' | 'inbound' | 'reserved'>('all')
  const [days, setDays] = useState(30)
  const [hoverIndex, setHoverIndex] = useState<number | null>(null)

  if (timeline.length < 2) {
    return <p className="sales-chart-empty">Not enough ledger history to show a trend.</p>
  }
  const view = timeline.slice(-days)
  const valueFor = (key: 'onHand' | 'inbound' | 'reserved', point: StockPoint) => {
    if (key === 'inbound' && fallback?.inbound != null) return fallback.inbound
    if (key === 'reserved' && fallback?.reserved != null) return fallback.reserved
    return point[key]
  }
  const width = 680
  const height = 250
  const left = 54
  const right = 12
  const top = 14
  const bottom = 34
  const plotWidth = width - left - right
  const plotHeight = height - top - bottom
  const visible = series === 'all' ? stockSeries : stockSeries.filter((entry) => entry.key === series)
  const allValues = visible.flatMap((entry) => view.map((point) => valueFor(entry.key, point)))
  const ticks = niceAxisTicks(0, Math.max(1, ...allValues), 4)
  const axisMax = ticks[ticks.length - 1] || 1
  const xFor = (index: number) => left + (index / (view.length - 1)) * plotWidth
  const yFor = (value: number) => top + plotHeight - (value / axisMax) * plotHeight
  const labelIndices = [...new Set([0, Math.floor((view.length - 1) / 2), view.length - 1])]
  const hovered = hoverIndex != null ? view[hoverIndex] : null
  const hoverX = hoverIndex != null ? xFor(hoverIndex) : 0
  const tooltipLines = hovered
    ? [
        hovered.date,
        ...visible.map((entry) => `${entry.label}: ${valueFor(entry.key, hovered)}`),
      ]
    : []
  const tooltipWidth = 190
  const tooltipHeight = 20 * tooltipLines.length + 14
  const tooltipX = Math.min(Math.max(hoverX + 8, left), width - right - tooltipWidth)
  const handleMove = (event: React.PointerEvent<SVGRectElement>) => {
    const svg = event.currentTarget.ownerSVGElement
    if (!svg) return
    const rect = svg.getBoundingClientRect()
    const viewX = ((event.clientX - rect.left) / rect.width) * width
    const index = Math.round(((viewX - left) / plotWidth) * (view.length - 1))
    setHoverIndex(Math.min(view.length - 1, Math.max(0, index)))
  }

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {[{ key: 'all' as const, label: 'All' }, ...stockSeries].map((entry) => (
          <button
            aria-pressed={series === entry.key}
            className={series === entry.key ? 'primary-button' : 'secondary-button'}
            key={entry.key}
            onClick={() => setSeries(entry.key)}
            type="button"
          >
            {entry.label}
          </button>
        ))}
        <select
          aria-label="Date range"
          className="field max-w-28"
          onChange={(event) => setDays(Number(event.target.value))}
          value={days}
        >
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
        </select>
      </div>
      <svg
        aria-describedby="stock-trend-description"
        aria-labelledby="stock-trend-title"
        preserveAspectRatio="xMidYMid meet"
        role="img"
        viewBox={`0 0 ${width} ${height}`}
      >
        <title id="stock-trend-title">Inventory health over time</title>
        <desc id="stock-trend-description">
          On hand, inbound, and reserved units per day from {view[0].date} through{' '}
          {view[view.length - 1].date}.
        </desc>
        {ticks.map((tick) => {
          const y = yFor(tick)
          return (
            <g key={tick}>
              <line className="sales-chart-gridline" x1={left} x2={width - right} y1={y} y2={y} />
              <text className="sales-chart-axis-label" textAnchor="end" x={left - 8} y={y + 4}>
                {tick}
              </text>
            </g>
          )
        })}
        {visible.map((entry) => (
          <polyline
            fill="none"
            key={entry.key}
            points={view
              .map((point, index) => `${xFor(index)},${yFor(valueFor(entry.key, point))}`)
              .join(' ')}
            stroke={entry.color}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2.5}
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {labelIndices.map((index) => (
          <text
            className="sales-chart-axis-label"
            key={view[index].date}
            textAnchor={index === 0 ? 'start' : index === view.length - 1 ? 'end' : 'middle'}
            x={xFor(index)}
            y={height - 10}
          >
            {new Intl.DateTimeFormat('en-PH', {
              month: 'short',
              day: 'numeric',
              timeZone: 'UTC',
            }).format(new Date(`${view[index].date}T00:00:00Z`))}
          </text>
        ))}
        <rect
          fill="transparent"
          height={plotHeight}
          onPointerLeave={() => setHoverIndex(null)}
          onPointerMove={handleMove}
          width={plotWidth}
          x={left}
          y={top}
        />
        {hovered && (
          <g pointerEvents="none">
            <line
              stroke="currentColor"
              strokeOpacity={0.25}
              x1={hoverX}
              x2={hoverX}
              y1={top}
              y2={top + plotHeight}
            />
            {visible.map((entry) => (
              <circle
                cx={hoverX}
                cy={yFor(valueFor(entry.key, hovered))}
                fill={entry.color}
                key={entry.key}
                r={3.5}
              />
            ))}
            <rect
              fill="rgba(15,23,42,0.94)"
              height={tooltipHeight}
              rx={6}
              width={tooltipWidth}
              x={tooltipX}
              y={top}
            />
            {tooltipLines.map((line, lineIndex) => (
              <text
                fill="#fff"
                fontSize={13}
                key={lineIndex}
                x={tooltipX + 10}
                y={top + 20 + lineIndex * 20}
              >
                {line}
              </text>
            ))}
          </g>
        )}
      </svg>
      <details className="chart-data-details">
        <summary>View daily inventory values as a table</summary>
        <div className="chart-data-scroll">
          <table className="chart-data-table chart-data-center">
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">On hand</th>
                <th scope="col">Inbound</th>
                <th scope="col">Reserved</th>
              </tr>
            </thead>
            <tbody>
              {view.map((point) => (
                <tr key={point.date}>
                  <th scope="row">{formatDate(point.date)}</th>
                  <td>{point.onHand}</td>
                  <td>{point.inbound}</td>
                  <td>{point.reserved}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  )
}
