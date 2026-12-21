import type { ReactNode } from 'react'
import { redirect } from 'next/navigation'
import { getCurrentUser, getWorkspaceProfiles } from '@/backend/auth/session'
import { getOperationsData } from '@/backend/operations/data'
import { getWorkspaceAccess, type WorkspaceSection } from '@/lib/workspace-access'
import { OperationsApp } from '../../_components/operations/OperationsApp'

export async function WorkspaceRoute({ section, children }: { section: WorkspaceSection; children: ReactNode }) {
  const user = await getCurrentUser()
  if (!user) redirect('/login')
  const access = getWorkspaceAccess(user.role, section)
  if (!access) redirect('/dashboard')
  const [data, profiles] = await Promise.all([getOperationsData(user), getWorkspaceProfiles()])
  return (
    <OperationsApp
      data={data}
      profiles={profiles}
      readOnly={access === 'view'}
      section={section}
      user={{ automaticAccess: user.automaticAccess, id: String(user.id), name: user.name, role: user.role }}
    >
      {children}
    </OperationsApp>
  )
}
