import { type WorkspaceSection } from '@/lib/workspace-access'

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
  receiving: ['Receiving', 'Track inbound purchase orders and completed receiving records.'],
  settings: ['Settings', 'Manage staff profiles, roles, and location-specific access.'],
  scan: ['Open Scanner', 'Scanner-ready workspace for stock receiving and sales lookup.'],
}

const dashboardTitles: Record<string, [string, string]> = {
  administrator: [
    'Operations overview',
    'Full-system exceptions, inventory health, users, WIP, and inbound activity.',
  ],
  procurement: [
    'Procurement overview',
    'Supplier commitments, purchase orders, receiving, and replenishment priorities.',
  ],
  inventory: [
    'Inventory control',
    'Stock health, warehouse balances, counts, and operational exceptions.',
  ],
  sales: [
    'Sales workspace',
    'Orders, returns, sell-through, and available inventory for customer commitments.',
  ],
  manager: [
    'Executive overview',
    'Read-only cross-functional performance, trends, risks, and system health.',
  ],
}

export const roleLabels: Record<string, string> = {
  administrator: 'Administrator',
  inventory: 'Inventory Staff',
  sales: 'Sales Staff',
  procurement: 'Procurement Staff',
  manager: 'Manager / Owner',
  production: 'Production / Warehouse Staff',
}

export const money = (value: number) =>
  `${process.env.NEXT_PUBLIC_CURRENCY_SYMBOL ?? '¤'}${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export const getWorkspaceTitle = (section: WorkspaceSection, role: string) =>
  section === 'dashboard' ? (dashboardTitles[role] ?? titles.dashboard) : titles[section]
