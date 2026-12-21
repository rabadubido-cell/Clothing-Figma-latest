import type { Access, FieldAccess } from 'payload'

export const roles = [
  'administrator',
  'inventory',
  'sales',
  'procurement',
  'manager',
  'production',
] as const

export type StaffRole = (typeof roles)[number]

export const isStaff = (
  user: unknown,
): user is { collection: 'users'; id: string; role: StaffRole } =>
  Boolean(
    user &&
    typeof user === 'object' &&
    'collection' in user &&
    user.collection === 'users' &&
    'role' in user &&
    roles.includes(user.role as StaffRole),
  )

export const allowRoles =
  (...allowed: StaffRole[]): Access =>
  ({ req }) =>
    isStaff(req.user) && allowed.includes(req.user.role)

export const allowStaff: Access = ({ req }) => isStaff(req.user)

export const denyFieldUpdate: FieldAccess = () => false

export const allowInventoryEvent: FieldAccess = ({ req }) =>
  isStaff(req.user) &&
  ['administrator', 'inventory', 'manager', 'production'].includes(req.user.role) &&
  req.context.inventoryEvent === true

export const createInventoryEvent: Access = ({ req }) =>
  isStaff(req.user) &&
  ['administrator', 'inventory', 'manager', 'production'].includes(req.user.role) &&
  req.context.inventoryEvent === true
