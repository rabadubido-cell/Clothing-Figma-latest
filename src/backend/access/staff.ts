export const roles = [
  'administrator',
  'inventory',
  'sales',
  'procurement',
  'manager',
  'production',
] as const

export type StaffRole = (typeof roles)[number]

/** DB `public.users.role` values (must match DB CHECK) mapped to internal keys. */
export const roleToStaffRole: Record<string, StaffRole> = {
  Administrator: 'administrator',
  'Inventory Staff': 'inventory',
  'Sales Staff': 'sales',
  'Procurement Staff': 'procurement',
  Manager: 'manager',
  'Production Staff': 'production',
}

export const staffRoleToDbRole: Record<StaffRole, string> = {
  administrator: 'Administrator',
  inventory: 'Inventory Staff',
  sales: 'Sales Staff',
  procurement: 'Procurement Staff',
  manager: 'Manager',
  production: 'Production Staff',
}

export const dbRoles = Object.keys(roleToStaffRole)

export const roleLabels: Record<StaffRole, string> = {
  administrator: 'Administrator',
  inventory: 'Inventory Staff',
  sales: 'Sales Staff',
  procurement: 'Procurement Staff',
  manager: 'Manager / Owner',
  production: 'Production / Warehouse Staff',
}

export const adminSections = [
  'dashboard',
  'products',
  'inventory',
  'materials-production',
  'warehouses',
  'sales-returns',
  'suppliers',
  'purchase-orders',
  'planning',
  'reports',
  'integrations',
  'users',
  'scan',
] as const

export type AdminSection = (typeof adminSections)[number]

const roleSections: Record<StaffRole, readonly AdminSection[]> = {
  administrator: adminSections.filter(
    (section) => section !== 'materials-production' && section !== 'warehouses',
  ),
  manager: adminSections.filter(
    (section) => !['users', 'materials-production', 'warehouses'].includes(section),
  ),
  inventory: [
    'dashboard',
    'products',
    'inventory',
    'sales-returns',
    'suppliers',
    'purchase-orders',
    'planning',
    'reports',
    'integrations',
    'scan',
  ],
  procurement: [
    'dashboard',
    'products',
    'inventory',
    'suppliers',
    'purchase-orders',
    'planning',
    'reports',
    'integrations',
  ],
  sales: ['dashboard', 'products', 'inventory', 'sales-returns', 'reports', 'integrations'],
  production: ['dashboard', 'products', 'inventory', 'reports', 'scan'],
}

export function canAccessSection(role: StaffRole, section: string): section is AdminSection {
  return (roleSections[role] as readonly string[]).includes(section)
}

export function allowedSections(role: StaffRole) {
  return roleSections[role]
}

export function isAdminSection(section: string): section is AdminSection {
  return (adminSections as readonly string[]).includes(section)
}

export function roleHome(role: StaffRole) {
  return allowedSections(role)[0] ?? 'dashboard'
}

export type AppUser = {
  id: string
  authId: string
  name: string
  email: string
  role: StaffRole
  status: 'active'
}
