import { randomBytes } from 'node:crypto'
import { cookies } from 'next/headers'
import { getPayloadClient } from '@/lib/payload'
import { hashSessionToken } from '@/backend/auth/session'

export async function POST(request: Request) {
  const input = (await request.json().catch(() => null)) as {
    email?: string
    password?: string
  } | null
  if (!input?.email || !input.password) {
    return Response.json({ error: 'Enter your email and password.' }, { status: 400 })
  }
  try {
    const payload = await getPayloadClient()
    const result = await payload.login({
      collection: 'users',
      data: { email: input.email.trim().toLowerCase(), password: input.password },
      overrideAccess: false,
    })
    if (!result.user || result.user.status !== 'active') {
      return Response.json({ error: 'This account is not active.' }, { status: 403 })
    }
    const sessionToken = randomBytes(32).toString('base64url')
    const expiresAt = new Date(Date.now() + 8 * 60 * 60 * 1000)
    await payload.create({
      collection: 'app-sessions',
      data: {
        tokenHash: hashSessionToken(sessionToken),
        user: result.user.id,
        expiresAt: expiresAt.toISOString(),
      },
      overrideAccess: true,
    })
    ;(await cookies()).set('app-session', sessionToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      expires: expiresAt,
    })
    return Response.json({ ok: true })
  } catch {
    return Response.json({ error: 'Email or password is incorrect.' }, { status: 401 })
  }
}
