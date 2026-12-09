import { cookies } from 'next/headers'
import { resolvePasswordSignIn } from '@/backend/auth/resolve-sign-in'

export async function POST(request: Request) {
  const input = (await request.json().catch(() => null)) as {
    email?: unknown
    password?: unknown
    next?: unknown
  } | null

  try {
    const cookieStore = await cookies()
    const result = await resolvePasswordSignIn({
      email: typeof input?.email === 'string' ? input.email : '',
      password: typeof input?.password === 'string' ? input.password : '',
      next: input?.next,
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (values) => {
          values.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options as never),
          )
        },
      },
    })
    if (!result.ok) {
      return Response.json(
        { error: result.error, verificationRequired: result.verificationRequired ?? false },
        { status: result.status },
      )
    }
    return Response.json(result)
  } catch (error) {
    console.error('Unified sign-in failed:', error)
    return Response.json({ error: 'Unable to sign in right now. Try again shortly.' }, { status: 500 })
  }
}
