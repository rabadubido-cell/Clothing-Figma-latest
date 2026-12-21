import { cookies } from 'next/headers'
import { getPayloadClient } from '@/lib/payload'

export async function POST(request: Request) {
  const input = (await request.json().catch(() => null)) as { userId?: string } | null
  if (!input?.userId?.trim()) {
    return Response.json({ error: 'Choose a staff profile.' }, { status: 400 })
  }
  const payload = await getPayloadClient()
  const users = await payload.find({
    collection: 'users',
    depth: 0,
    limit: 1,
    overrideAccess: true,
    where: {
      and: [{ id: { equals: input.userId.trim() } }, { status: { equals: 'active' } }],
    },
  })
  const user = users.docs[0]
  if (!user) return Response.json({ error: 'That staff profile is not active.' }, { status: 404 })

  ;(await cookies()).set('workspace-user', String(user.id), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 30,
  })
  return Response.json({
    ok: true,
    profile: { id: String(user.id), name: user.name, role: user.role },
  })
}

export async function DELETE() {
  ;(await cookies()).delete('workspace-user')
  return Response.json({ ok: true })
}
