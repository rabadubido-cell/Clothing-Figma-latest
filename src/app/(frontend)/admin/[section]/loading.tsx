import { cookies } from 'next/headers'
import { AdminSkeleton } from '../../_components/operations/AdminSkeleton'

export default async function AdminSectionLoading() {
  const theme = (await cookies()).get('threadline-theme')?.value === 'dark' ? 'dark' : 'light'
  return <AdminSkeleton theme={theme} />
}
