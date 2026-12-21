import { cookies } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { getCurrentUser } from '@/backend/auth/session'
import { canAccessSection, isAdminSection, roleHome } from '@/backend/access/staff'
import { getOperationsData } from '@/backend/operations/data'
import { OperationsApp } from '../../_components/operations/OperationsApp'
import { RealtimeRefresher } from '../../_components/operations/RealtimeRefresher'

export default async function AdminSectionPage({
  params,
}: {
  params: Promise<{ section: string }>
}) {
  const { section } = await params
  if (!isAdminSection(section)) notFound()
  const user = await getCurrentUser()
  if (!user) redirect('/login')
  if (!canAccessSection(user.role, section)) redirect(`/admin/${roleHome(user.role)}`)
  const theme = (await cookies()).get('threadline-theme')?.value === 'dark' ? 'dark' : 'light'
  const data = await getOperationsData(user, section)
  return (
    <>
      <OperationsApp
        data={data}
        initialTheme={theme}
        section={section}
        user={{ name: user.name, role: user.role }}
      />
      {process.env.SUPABASE_URL && process.env.SUPABASE_PUBLISHABLE_KEY && (
        <RealtimeRefresher
          supabaseKey={process.env.SUPABASE_PUBLISHABLE_KEY}
          supabaseUrl={process.env.SUPABASE_URL}
        />
      )}
    </>
  )
}
