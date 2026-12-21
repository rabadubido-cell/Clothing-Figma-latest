import { describe, expect, it } from 'vitest'
import { getWorkspaceAccess, getWorkspaceNavigation } from './workspace-access'

describe('workspace navigation', () => {
  it('keeps the administrator main navigation in the requested order', () => {
    expect(
      getWorkspaceNavigation('administrator')
        .slice(0, 12)
        .map((item) => item.label),
    ).toEqual([
      'Dashboard',
      'Products',
      'Inventory',
      'Materials & Production',
      'Warehouses',
      'Sales & Returns',
      'Suppliers',
      'Purchase Orders',
      'Planning',
      'Open Scanner',
      'Reports',
      'Integrations',
    ])
  })

  it('uses exact role-specific sections', () => {
    expect(getWorkspaceNavigation('procurement').map((item) => item.key)).toEqual([
      'dashboard',
      'products',
      'warehouses',
      'suppliers',
      'purchase-orders',
      'planning',
      'reports',
      'receiving',
    ])
    expect(getWorkspaceNavigation('sales').map((item) => item.key)).toEqual([
      'dashboard',
      'products',
      'inventory',
      'sales-returns',
      'scan',
      'reports',
    ])
  })

  it('marks role-restricted workspaces as view only', () => {
    expect(getWorkspaceAccess('manager', 'integrations')).toBe('view')
    expect(getWorkspaceAccess('inventory', 'purchase-orders')).toBe('view')
    expect(getWorkspaceAccess('sales', 'inventory')).toBe('view')
    expect(getWorkspaceAccess('administrator', 'settings')).toBe('full')
    expect(getWorkspaceAccess('sales', 'settings')).toBeNull()
  })
})
