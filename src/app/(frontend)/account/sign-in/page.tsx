import { redirect } from 'next/navigation'

export default async function CustomerSignInPage({
  searchParams,
}: {
  searchParams: Promise<{ verification?: string; next?: string }>
}) {
  const { verification, next } = await searchParams
  const params = new URLSearchParams()
  params.set('next', next?.startsWith('/') ? next : '/e-com/account')
  if (verification) params.set('verification', verification)
  redirect(`/login?${params.toString()}`)
}
