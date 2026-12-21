import 'server-only'
import { createHash } from 'node:crypto'
import { cookies } from 'next/headers'
import { getPayloadClient } from '@/lib/payload'

export const hashSessionToken = (token: string) => createHash('sha256').update(token).digest('hex')

const workspaceNames: Record<string, string> = {
  administrator: 'Avery Santos',
  inventory: 'Mia Reyes',
  manager: 'Sam Villanueva',
  procurement: 'Lena Garcia',
  sales: 'Nico Cruz',
}

const withWorkspaceName = <T extends { name: string; role: string }>(user: T) => ({
  ...user,
  name: workspaceNames[user.role] ?? user.name,
})

export async function getCurrentUser() {
  const cookieStore = await cookies()
  const selectedUserId = cookieStore.get('workspace-user')?.value
  const payload = await getPayloadClient()
  if (selectedUserId) {
    const selectedUsers = await payload.find({
      collection: 'users',
      depth: 0,
      limit: 1,
      overrideAccess: true,
      where: {
        and: [{ id: { equals: selectedUserId } }, { status: { equals: 'active' } }],
      },
    })
    const selectedUser = selectedUsers.docs[0]
    if (selectedUser) {
      return {
        ...withWorkspaceName(selectedUser),
        automaticAccess: true,
        collection: 'users' as const,
      }
    }
  }

  const token = cookieStore.get('app-session')?.value
  if (token) {
    const sessions = await payload.find({
      collection: 'app-sessions',
      depth: 1,
      limit: 1,
      overrideAccess: true,
      where: {
        and: [
          { tokenHash: { equals: hashSessionToken(token) } },
          { expiresAt: { greater_than: new Date().toISOString() } },
        ],
      },
    })
    const user = sessions.docs[0]?.user
    if (user && typeof user === 'object' && user.status === 'active') {
      return { ...withWorkspaceName(user), automaticAccess: false, collection: 'users' as const }
    }
  }

  const automaticUsers = await payload.find({
    collection: 'users',
    depth: 0,
    limit: 1,
    overrideAccess: true,
    where: {
      and: [{ status: { equals: 'active' } }, { role: { equals: 'administrator' } }],
    },
  })
  const automaticUser = automaticUsers.docs[0]
  return automaticUser
    ? {
        ...automaticUser,
        automaticAccess: true,
        collection: 'users' as const,
        name: workspaceNames.administrator,
      }
    : null
}

export async function getWorkspaceProfiles() {
  const payload = await getPayloadClient()
  const profiles = await payload.find({
    collection: 'users',
    depth: 0,
    limit: 100,
    overrideAccess: true,
    sort: 'name',
    where: { status: { equals: 'active' } },
  })
  return ['administrator', 'procurement', 'inventory', 'sales', 'manager'].flatMap((role) => {
    const profile = profiles.docs.find((candidate) => candidate.role === role)
    return profile
      ? [{ id: String(profile.id), name: workspaceNames[profile.role], role: profile.role }]
      : []
  })
}
