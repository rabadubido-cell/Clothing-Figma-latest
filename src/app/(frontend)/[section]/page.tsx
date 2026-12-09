import { notFound, redirect } from 'next/navigation'
import { isAdminSection } from '@/backend/access/staff'

export default async function LegacySectionPage({
  params,
}: {
  params: Promise<{ section: string }>
}) {
  const { section } = await params
  if (!isAdminSection(section)) notFound()
  redirect(`/admin/${encodeURIComponent(section)}`)
}
