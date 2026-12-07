import { beforeEach, describe, expect, it, vi } from 'vitest'

const {
  createCustomerAuthClient,
  getCustomerEmailDeliverySetupError,
  getCustomerVerificationRedirectUrl,
  ensureCustomerProfileFromAuthenticatedAuth,
  ensureCustomerProfileFromVerifiedAuth,
  getUser,
  resend,
  signInWithPassword,
  signUp,
  signOut,
  sql,
} = vi.hoisted(() => ({
  createCustomerAuthClient: vi.fn(),
  getCustomerEmailDeliverySetupError: vi.fn(),
  getCustomerVerificationRedirectUrl: vi.fn(),
  ensureCustomerProfileFromAuthenticatedAuth: vi.fn(),
  ensureCustomerProfileFromVerifiedAuth: vi.fn(),
  getUser: vi.fn(),
  resend: vi.fn(),
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  signOut: vi.fn(),
  sql: vi.fn(),
}))

vi.mock('@/backend/storefront/auth', () => ({
  createCustomerAuthClient,
  getCustomerEmailDeliverySetupError,
  getCustomerVerificationRedirectUrl,
}))
vi.mock('@/backend/storefront/data', () => ({
  ensureCustomerProfileFromAuthenticatedAuth,
  ensureCustomerProfileFromVerifiedAuth,
}))
vi.mock('@/lib/db', () => ({ sql }))

import { POST as signup } from './signup/route'
import { POST as login } from './login/route'
import { POST as resendVerification } from './resend-verification/route'
import { POST as completeProfile } from './profile/complete/route'

function request(path: string, body: unknown) {
  return new Request(`http://localhost/api/customer/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

describe('customer authentication routes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getCustomerVerificationRedirectUrl.mockReturnValue(
      'http://localhost:3000/api/customer/auth/callback',
    )
    getCustomerEmailDeliverySetupError.mockImplementation((error: { code?: string }) =>
      error.code === 'email_address_not_authorized'
        ? 'Configure custom SMTP in Supabase Auth.'
        : error.code === 'email_provider_disabled'
          ? 'Re-enable the Supabase Auth Email provider.'
          : null,
    )
    createCustomerAuthClient.mockResolvedValue({
      auth: { getUser, resend, signInWithPassword, signUp, signOut },
    })
  })

  it('creates customer accounts with a confirmation redirect', async () => {
    signUp.mockResolvedValue({ data: { user: null, session: null }, error: null })

    const response = await signup(
      request('signup', {
        email: '  customer@gmail.com ',
        password: 'a-secure-password',
        fullName: 'Customer Name',
        phone: '09123456789',
      }),
    )

    expect(response.status).toBe(200)
    expect(signUp).toHaveBeenCalledWith({
      email: 'customer@gmail.com',
      password: 'a-secure-password',
      options: {
        emailRedirectTo: 'http://localhost:3000/api/customer/auth/callback',
        data: { full_name: 'Customer Name', phone: '09123456789' },
      },
    })
    expect(await response.json()).toMatchObject({ verificationRequired: true })
  })

  it('creates the profile and signs in when email confirmation is disabled', async () => {
    const user = {
      id: 'auth-user-2',
      email: 'customer@example.test',
      user_metadata: { full_name: 'Customer Name', phone: '09123456789' },
    }
    signUp.mockResolvedValue({
      data: { user, session: { access_token: 'session' } },
      error: null,
    })
    ensureCustomerProfileFromAuthenticatedAuth.mockResolvedValue({
      authId: user.id,
      email: user.email,
      fullName: 'Customer Name',
      phone: '09123456789',
    })

    const response = await signup(
      request('signup', {
        email: user.email,
        password: 'a-secure-password',
        fullName: 'Customer Name',
        phone: '09123456789',
      }),
    )

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true, authenticated: true })
    expect(ensureCustomerProfileFromAuthenticatedAuth).toHaveBeenCalledWith(user)
  })

  it('keeps an authenticated signup session when profile metadata needs completion', async () => {
    const user = {
      id: 'auth-user-3',
      email: 'customer@example.test',
      user_metadata: {},
    }
    signUp.mockResolvedValue({
      data: { user, session: { access_token: 'session' } },
      error: null,
    })
    ensureCustomerProfileFromAuthenticatedAuth.mockResolvedValue(null)

    const response = await signup(
      request('signup', {
        email: user.email,
        password: 'a-secure-password',
        fullName: 'Customer Name',
        phone: '09123456789',
      }),
    )

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      ok: true,
      authenticated: true,
      profileRequired: true,
    })
    expect(signOut).not.toHaveBeenCalled()
  })

  it('explains when Supabase blocks customer email delivery', async () => {
    const authError = { code: 'email_address_not_authorized', status: 422 }
    signUp.mockResolvedValue({ error: authError })

    const response = await signup(
      request('signup', {
        email: 'customer@gmail.com',
        password: 'a-secure-password',
        fullName: 'Customer Name',
        phone: '09123456789',
      }),
    )

    expect(response.status).toBe(503)
    expect(await response.json()).toEqual({ error: 'Configure custom SMTP in Supabase Auth.' })
  })

  it('explains when the Supabase Email provider is disabled', async () => {
    signUp.mockResolvedValue({ error: { code: 'email_provider_disabled', status: 400 } })

    const response = await signup(
      request('signup', {
        email: 'customer@gmail.com',
        password: 'a-secure-password',
        fullName: 'Customer Name',
        phone: '09123456789',
      }),
    )

    expect(response.status).toBe(503)
    expect(await response.json()).toEqual({
      error: 'Re-enable the Supabase Auth Email provider.',
    })
  })

  it('resends a signup confirmation to the normalized address', async () => {
    resend.mockResolvedValue({ error: null })

    const response = await resendVerification(
      request('resend-verification', { email: ' Customer@gmail.com ' }),
    )

    expect(response.status).toBe(200)
    expect(resend).toHaveBeenCalledWith({
      type: 'signup',
      email: 'customer@gmail.com',
      options: { emailRedirectTo: 'http://localhost:3000/api/customer/auth/callback' },
    })
  })

  it('surfaces SMTP delivery failures when resending a confirmation', async () => {
    resend.mockResolvedValue({ error: { code: 'smtp_unavailable', status: 500 } })

    const response = await resendVerification(
      request('resend-verification', { email: 'customer@gmail.com' }),
    )

    expect(response.status).toBe(502)
    expect(await response.json()).toMatchObject({
      error: expect.stringContaining('Unable to send the verification email.'),
    })
  })

  it('marks unconfirmed email during sign-in so the user can resend verification', async () => {
    signInWithPassword.mockResolvedValue({
      data: { user: null },
      error: { code: 'email_not_confirmed' },
    })

    const response = await login(
      request('login', { email: 'customer@gmail.com', password: 'a-secure-password' }),
    )

    expect(response.status).toBe(403)
    expect(await response.json()).toMatchObject({ verificationRequired: true })
    expect(sql).not.toHaveBeenCalled()
  })

  it('repairs a profile after an authenticated sign-in without email confirmation', async () => {
    const user = {
      id: 'auth-user-1',
      email: 'customer@example.test',
      email_confirmed_at: null,
      user_metadata: { full_name: 'Customer Name', phone: '09123456789' },
    }
    signInWithPassword.mockResolvedValue({
      data: { user, session: { access_token: 'session' } },
      error: null,
    })
    sql.mockResolvedValueOnce([]).mockResolvedValueOnce([])
    ensureCustomerProfileFromAuthenticatedAuth.mockResolvedValue({
      authId: user.id,
      email: user.email,
      fullName: 'Customer Name',
      phone: '09123456789',
    })

    const response = await login(
      request('login', { email: user.email, password: 'a-secure-password' }),
    )

    expect(response.status).toBe(200)
    expect(ensureCustomerProfileFromAuthenticatedAuth).toHaveBeenCalledWith(user)
  })

  it('keeps a signed-in customer session when profile details need completion', async () => {
    const user = {
      id: 'auth-user-4',
      email: 'customer@example.test',
      user_metadata: {},
    }
    signInWithPassword.mockResolvedValue({
      data: { user, session: { access_token: 'session' } },
      error: null,
    })
    sql.mockResolvedValueOnce([]).mockResolvedValueOnce([])
    ensureCustomerProfileFromAuthenticatedAuth.mockResolvedValue(null)

    const response = await login(
      request('login', { email: user.email, password: 'a-secure-password' }),
    )

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true, profileRequired: true })
    expect(signOut).not.toHaveBeenCalled()
  })

  it('creates a profile only for the authenticated non-staff user', async () => {
    const user = { id: 'auth-user-5', email: 'customer@example.test' }
    getUser.mockResolvedValue({ data: { user }, error: null })
    sql.mockResolvedValueOnce([]).mockResolvedValueOnce([])

    const response = await completeProfile(
      request('profile/complete', { fullName: 'Customer Name', phone: '09123456789' }),
    )

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true })
    expect(sql).toHaveBeenCalledTimes(2)
    expect(sql.mock.calls[1][0].join(' ')).toContain('insert into public.customer_profiles')
    expect(sql.mock.calls[1]).toContain(user.id)
  })

  it('does not create customer profiles for staff accounts', async () => {
    getUser.mockResolvedValue({
      data: { user: { id: 'auth-staff-1', email: 'staff@example.test' } },
      error: null,
    })
    sql.mockResolvedValueOnce([{}])

    const response = await completeProfile(
      request('profile/complete', { fullName: 'Staff User', phone: '09123456789' }),
    )

    expect(response.status).toBe(403)
    expect(signOut).toHaveBeenCalledTimes(1)
    expect(sql).toHaveBeenCalledTimes(1)
  })

  it('rejects invalid profile details before database access', async () => {
    const response = await completeProfile(
      request('profile/complete', { fullName: ' ', phone: '09123456789' }),
    )

    expect(response.status).toBe(400)
    expect(await response.json()).toMatchObject({
      error: 'Enter your name and a valid phone number.',
    })
    expect(getUser).not.toHaveBeenCalled()
    expect(sql).not.toHaveBeenCalled()
  })
})
