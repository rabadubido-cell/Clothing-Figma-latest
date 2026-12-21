export type WorkspaceAccessMode = 'full' | 'view'

export type WorkspaceSection =
  | 'dashboard'
  | 'products'
  | 'inventory'
  | 'materials-production'
  | 'warehouses'
  | 'sales-returns'
  | 'suppliers'
  | 'purchase-orders'
  | 'planning'
  | 'scan'
  | 'reports'
  | 'integrations'
  | 'receiving'
  | 'settings'

type NavigationItem = {
  access: WorkspaceAccessMode
  icon:
    | 'dashboard'
    | 'products'
    | 'inventory'
    | 'production'
    | 'warehouses'
    | 'sales'
    | 'suppliers'
    | 'purchasing'
    | 'planning'
    | 'scanner'
    | 'reports'
    | 'integrations'
    | 'receiving'
    | 'settings'
  key: WorkspaceSection
  label: string
}

const navigation = {
  dashboard: { icon: 'dashboard', label: 'Dashboard' },
  products: { icon: 'products', label: 'Products' },
  inventory: { icon: 'inventory', label: 'Inventory' },
  'materials-production': { icon: 'production', label: 'Materials & Production' },
  warehouses: { icon: 'warehouses', label: 'Warehouses' },
  'sales-returns': { icon: 'sales', label: 'Sales & Returns' },
  suppliers: { icon: 'suppliers', label: 'Suppliers' },
  'purchase-orders': { icon: 'purchasing', label: 'Purchase Orders' },
  planning: { icon: 'planning', label: 'Planning' },
  scan: { icon: 'scanner', label: 'Open Scanner' },
  reports: { icon: 'reports', label: 'Reports' },
  integrations: { icon: 'integrations', label: 'Integrations' },
  receiving: { icon: 'receiving', label: 'Receiving' },
  settings: { icon: 'settings', label: 'Settings' },
} as const

const item = (
  key: WorkspaceSection,
  access: WorkspaceAccessMode = 'full',
  label: string = navigation[key].label,
): NavigationItem => ({ key, access, icon: navigation[key].icon, label })

export const workspaceNavigation: Record<string, NavigationItem[]> = {
  administrator: [
    item('dashboard'),
    item('products'),
    item('inventory'),
    item('materials-production'),
    item('warehouses'),
    item('sales-returns'),
    item('suppliers'),
    item('purchase-orders'),
    item('planning'),
    item('scan'),
    item('reports'),
    item('integrations'),
    item('receiving'),
    item('settings'),
  ],
  procurement: [
    item('dashboard'),
    item('products', 'view', 'Products (View Only)'),
    item('warehouses', 'view', 'Warehouses (View Only)'),
    item('suppliers'),
    item('purchase-orders'),
    item('planning'),
    item('reports'),
    item('receiving'),
  ],
  inventory: [
    item('dashboard'),
    item('products'),
    item('inventory'),
    item('materials-production'),
    item('warehouses'),
    item('purchase-orders', 'view', 'Purchase Orders (View Only)'),
    item('planning'),
    item('scan'),
    item('reports'),
  ],
  sales: [
    item('dashboard'),
    item('products', 'view', 'Products (View Only)'),
    item('inventory', 'view', 'Inventory (View Only)'),
    item('sales-returns'),
    item('scan'),
    item('reports', 'full', 'Reports (Sales Only)'),
  ],
  manager: [
    item('dashboard'),
    item('products', 'view', 'Products (View Only)'),
    item('inventory', 'view', 'Inventory (View Only)'),
    item('materials-production', 'view', 'Materials & Production (View Only)'),
    item('warehouses', 'view', 'Warehouses (View Only)'),
    item('sales-returns', 'view', 'Sales & Returns (View Only)'),
    item('suppliers', 'view', 'Suppliers (View Only)'),
    item('purchase-orders', 'view', 'Purchase Orders (View Only)'),
    item('planning', 'view', 'Planning (View Only)'),
    item('reports'),
    item('integrations', 'view', 'Integrations (View Only)'),
  ],
}

export const workspaceSections = Object.keys(navigation) as WorkspaceSection[]

export function getWorkspaceNavigation(role: string) {
  return workspaceNavigation[role] ?? [item('dashboard', 'view')]
}

export function getWorkspaceAccess(role: string, section: string) {
  return getWorkspaceNavigation(role).find((entry) => entry.key === section)?.access ?? null
}
