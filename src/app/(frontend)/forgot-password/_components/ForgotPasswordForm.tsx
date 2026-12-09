'use client'

import { useState } from 'react'
import { ArrowRight, LoaderCircle } from 'lucide-react'

export function ForgotPasswordForm() {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  async function submit(formData: FormData) {
    setPending(true)
    setError('')
    setMessage('')
    try {
      const response = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: formData.get('email') }),
      })
      const result = (await response.json()) as { error?: string; message?: string }
      if (!response.ok) throw new Error(result.error ?? 'Unable to request a password reset.')
      setMessage(result.message ?? 'If an account exists for this email, a password reset link will be sent.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to request a password reset.')
    } finally {
      setPending(false)
    }
  }

  return (
    <form action={submit} className="mt-9 space-y-5">
      <div>
        <label className="mb-2 block text-sm font-medium text-stone-800" htmlFor="email">Email</label>
        <input autoComplete="email" className="field" id="email" name="email" required type="email" />
      </div>
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
      {message && <p className="rounded-lg bg-stone-100 px-3 py-2 text-sm text-stone-700" role="status">{message}</p>}
      <button aria-busy={pending} className="primary-button w-full justify-center" disabled={pending} type="submit">
        {pending ? <LoaderCircle aria-hidden="true" className="animate-spin" size={17} /> : null}
        {pending ? 'Sending…' : 'Send reset link'}
        {!pending && <ArrowRight aria-hidden="true" size={17} strokeWidth={2} />}
      </button>
    </form>
  )
}
