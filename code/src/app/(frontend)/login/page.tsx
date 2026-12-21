import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/backend/auth/session'

export default async function LoginPage() {
  if (await getCurrentUser()) redirect('/dashboard')
  return (
    <main className="grid min-h-screen place-items-center bg-[#f7f6f2] px-6 py-12">
      <section className="w-full max-w-lg rounded-2xl bg-white p-8 text-center shadow-[0_0_0_1px_rgba(15,23,42,.08),0_16px_48px_rgba(15,23,42,.08)]">
        <span className="mx-auto grid size-12 place-items-center rounded-xl bg-[#173d32] text-lg font-bold text-white">
          T
        </span>
        <h1 className="mt-6 text-2xl font-semibold tracking-[-0.03em] text-slate-950">
          Workspace access unavailable
        </h1>
        <p className="mt-3 text-sm leading-6 text-slate-500">
          Automatic access needs one active Administrator staff record for inventory audit history.
        </p>
      </section>
    </main>
  )
}
