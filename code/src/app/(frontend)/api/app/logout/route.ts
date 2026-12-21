import { cookies } from 'next/headers'
import { getPayloadClient } from '@/lib/payload'
import { hashSessionToken } from '@/backend/auth/session'

export async function POST() {
  const cookieStore = await cookies()
  const token = cookieStore.get('app-session')?.value
  if (token) {
    const payload = await getPayloadClient()
    await payload.delete({
      collection: 'app-sessions',
      overrideAccess: true,
      where: { tokenHash: { equals: hashSessionToken(token) } },
    })
  }
  cookieStore.delete('app-session')
  return Response.json({ ok: true })
}
