'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, LoaderCircle } from 'lucide-react'

export function ResetPasswordForm() {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function submit(formData: FormData) {
    setPending(true)
    setError('')
    const password = String(formData.get('password') ?? '')
    const confirm = String(formData.get('confirm') ?? '')
    if (password !== confirm) {
      setError('Passwords do not match.')
      setPending(false)
      return
    }
    let leaving = false
    try {
      const response = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      })
      const result = (await response.json()) as { error?: string; redirect?: string }
      if (!response.ok) throw new Error(result.error ?? 'Unable to reset password.')
      leaving = true
      router.replace(result.redirect ?? '/login')
      router.refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to reset password.')
    } finally {
      if (!leaving) setPending(false)
    }
  }

  return (
    <form action={submit} className="mt-9 space-y-5">
      <div>
        <label className="mb-2 block text-sm font-medium text-stone-800" htmlFor="password">New password</label>
        <input autoComplete="new-password" className="field" id="password" minLength={8} name="password" required type="password" />
      </div>
      <div>
        <label className="mb-2 block text-sm font-medium text-stone-800" htmlFor="confirm">Confirm password</label>
        <input autoComplete="new-password" className="field" id="confirm" minLength={8} name="confirm" required type="password" />
      </div>
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
      <button aria-busy={pending} className="primary-button w-full justify-center" disabled={pending} type="submit">
        {pending ? <LoaderCircle aria-hidden="true" className="animate-spin" size={17} /> : null}
        {pending ? 'Saving…' : 'Set new password'}
        {!pending && <ArrowRight aria-hidden="true" size={17} strokeWidth={2} />}
      </button>
    </form>
  )
}
