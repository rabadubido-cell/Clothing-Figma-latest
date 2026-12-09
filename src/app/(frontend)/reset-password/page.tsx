import Link from 'next/link'
import { ResetPasswordForm } from './_components/ResetPasswordForm'

export default function ResetPasswordPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f7f6f2] px-6 py-12">
      <div className="w-full max-w-[430px]">
        <p className="text-sm font-medium text-[#2d6a56]">Account access</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-[-0.04em] text-stone-950">Choose a new password</h1>
        <p className="mt-3 leading-7 text-stone-600">Use the link from your email, then set a new password.</p>
        <ResetPasswordForm />
        <p className="mt-6 text-sm text-stone-600"><Link className="underline-offset-4 hover:underline" href="/login">Back to sign in</Link></p>
      </div>
    </main>
  )
}
