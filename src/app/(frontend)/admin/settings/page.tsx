import { cookies } from 'next/headers'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/backend/auth/session'
import { AdminThemeToggle } from './_components/AdminThemeToggle'

export default async function SettingsPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')
  const theme = (await cookies()).get('threadline-theme')?.value === 'dark' ? 'dark' : 'light'

  return (
    <div className="operations-shell min-h-screen" data-theme={theme}>
      <main className="mx-auto max-w-[760px] px-4 py-10 sm:px-7 lg:px-9">
        <Link className="text-action" href="/admin/dashboard">
          ‹ Back to operations
        </Link>
        <h1 className="mt-4 text-3xl font-semibold tracking-[-0.03em] text-slate-950">Settings</h1>

        <section className="surface mt-6 p-6">
          <h2 className="font-semibold text-slate-950">Appearance</h2>
          <p className="mt-1 text-sm text-slate-500">Choose how the operations workspace looks.</p>
          <div className="mt-4">
            <AdminThemeToggle />
          </div>
        </section>

        <section className="surface mt-6 p-6">
          <h2 className="font-semibold text-slate-950">Account</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <div>
              <dt className="text-slate-500">Name</dt>
              <dd className="font-medium text-slate-900">{user.name}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Role</dt>
              <dd className="font-medium text-slate-900">{user.role}</dd>
            </div>
          </dl>
          <p className="mt-5 text-sm text-slate-500">
            Need a password change? Use{' '}
            <Link className="text-teal-700 hover:underline" href="/login">
              the login page
            </Link>{' '}
            to reset it.
          </p>
        </section>
      </main>
    </div>
  )
}
