import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getClaims, sql } = vi.hoisted(() => ({
  getClaims: vi.fn(),
  sql: vi.fn(),
}))

vi.mock('server-only', () => ({}))
vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: () => [] }) }))
vi.mock('@/lib/supabase', () => ({
  createSupabaseAuthClient: () => ({ auth: { getClaims } }),
}))
vi.mock('@/lib/db', () => ({ sql }))

import { getCurrentUser } from './session'

describe('getCurrentUser', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('maps verified claims onto the active staff record', async () => {
    getClaims.mockResolvedValue({
      data: { claims: { sub: 'auth-1', email: 'manager@example.test' } },
      error: null,
    })
    sql.mockResolvedValue([
      { user_id: 7, name: 'Test Manager', email: 'manager@example.test', role: 'Manager' },
    ])

    await expect(getCurrentUser()).resolves.toEqual({
      id: '7',
      authId: 'auth-1',
      name: 'Test Manager',
      email: 'manager@example.test',
      role: 'manager',
      status: 'active',
    })
  })

  it('returns null without a session and skips the database', async () => {
    getClaims.mockResolvedValue({ data: null, error: null })

    await expect(getCurrentUser()).resolves.toBeNull()
    expect(sql).not.toHaveBeenCalled()
  })

  it('returns null when the account is missing or inactive', async () => {
    getClaims.mockResolvedValue({ data: { claims: { sub: 'auth-1' } }, error: null })
    sql.mockResolvedValue([])

    await expect(getCurrentUser()).resolves.toBeNull()
  })
})
