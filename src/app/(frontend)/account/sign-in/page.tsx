import { redirect } from 'next/navigation'

export default async function CustomerSignInPage({
  searchParams,
}: {
  searchParams: Promise<{ verification?: string }>
}) {
  const { verification } = await searchParams
  redirect(
    `/e-com/account/sign-in${verification ? `?verification=${encodeURIComponent(verification)}` : ''}`,
  )
}
