import { beforeEach, describe, expect, it, vi } from 'vitest'

const { cookies, getPayloadClient } = vi.hoisted(() => ({
  cookies: vi.fn(),
  getPayloadClient: vi.fn(),
}))

vi.mock('next/headers', () => ({ cookies }))
vi.mock('@/lib/payload', () => ({ getPayloadClient }))
vi.mock('server-only', () => ({}))

import { getCurrentUser } from './session'

const administrator = {
  collection: 'users',
  email: 'admin@example.test',
  id: 'user-1',
  name: 'Demo Administrator',
  role: 'administrator',
  status: 'active',
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('automatic workspace access', () => {
  it('uses an active administrator audit identity when no app session exists', async () => {
    cookies.mockResolvedValue({ get: vi.fn().mockReturnValue(undefined) })
    const find = vi.fn().mockResolvedValue({ docs: [administrator] })
    getPayloadClient.mockResolvedValue({ find })

    const user = await getCurrentUser()

    expect(user).toEqual(
      expect.objectContaining({
        automaticAccess: true,
        collection: 'users',
        id: 'user-1',
        name: 'Avery Santos',
        role: 'administrator',
      }),
    )
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'users',
        overrideAccess: true,
        where: {
          and: [{ status: { equals: 'active' } }, { role: { equals: 'administrator' } }],
        },
      }),
    )
  })

  it('preserves a valid signed-in staff session when one already exists', async () => {
    cookies.mockResolvedValue({
      get: vi.fn((name: string) =>
        name === 'app-session' ? { value: 'session-token' } : undefined,
      ),
    })
    const find = vi.fn().mockResolvedValue({
      docs: [{ user: administrator }],
    })
    getPayloadClient.mockResolvedValue({ find })

    const user = await getCurrentUser()

    expect(user).toEqual(expect.objectContaining({ automaticAccess: false, name: 'Avery Santos' }))
    expect(find).toHaveBeenCalledTimes(1)
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({ collection: 'app-sessions', overrideAccess: true }),
    )
  })

  it('uses the active staff profile selected from the profile menu', async () => {
    cookies.mockResolvedValue({
      get: vi.fn((name: string) => (name === 'workspace-user' ? { value: 'user-2' } : undefined)),
    })
    const inventoryUser = {
      ...administrator,
      id: 'user-2',
      name: 'Inventory Staff',
      role: 'inventory',
    }
    const find = vi.fn().mockResolvedValue({ docs: [inventoryUser] })
    getPayloadClient.mockResolvedValue({ find })

    const user = await getCurrentUser()

    expect(user).toEqual(
      expect.objectContaining({
        automaticAccess: true,
        id: 'user-2',
        name: 'Mia Reyes',
        role: 'inventory',
      }),
    )
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'users',
        where: {
          and: [{ id: { equals: 'user-2' } }, { status: { equals: 'active' } }],
        },
      }),
    )
  })
})
