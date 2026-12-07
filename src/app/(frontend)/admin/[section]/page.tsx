import { notFound, redirect } from 'next/navigation'
import { getCurrentUser } from '@/backend/auth/session'
import { getOperationsData } from '@/backend/operations/data'
import { OperationsApp } from '../../_components/operations/OperationsApp'

const sections = [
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
]

const roleSections: Record<string, string[]> = {
  administrator: sections.filter(
    (section) => section !== 'materials-production' && section !== 'warehouses',
  ),
  manager: sections.filter(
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

export default async function AdminSectionPage({
  params,
}: {
  params: Promise<{ section: string }>
}) {
  const { section } = await params
  if (!sections.includes(section)) notFound()
  const user = await getCurrentUser()
  if (!user) redirect('/admin/login')
  if (!roleSections[user.role]?.includes(section)) redirect('/admin/dashboard')
  const data = await getOperationsData(user)
  return <OperationsApp data={data} section={section} user={{ name: user.name, role: user.role }} />
}
