'use client'

import { useRef, useState } from 'react'
import { ArrowRight, LoaderCircle, LockKeyhole } from 'lucide-react'
import { useRouter } from 'next/navigation'

export function LoginForm() {
  const router = useRouter()
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const pendingRef = useRef(false)

  async function submit(formData: FormData) {
    if (pendingRef.current) return
    pendingRef.current = true
    setPending(true)
    setError('')
    try {
      const response = await fetch('/api/app/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: formData.get('email'),
          password: formData.get('password'),
        }),
      })
      const result = (await response.json()) as { error?: string }
      if (!response.ok) throw new Error(result.error ?? 'Unable to sign in. Try again.')
      router.replace('/admin/dashboard')
      router.refresh()
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Unable to sign in. Try again.')
      pendingRef.current = false
      setPending(false)
    }
  }

  return (
    <form action={submit} className="mt-9 space-y-5">
      <div>
        <label className="mb-2 block text-sm font-medium text-stone-800" htmlFor="email">
          Work email
        </label>
        <input
          autoComplete="email"
          className="field"
          id="email"
          name="email"
          placeholder="you@company.com"
          required
          type="email"
        />
      </div>
      <div>
        <div className="mb-2 flex items-center justify-between">
          <label className="text-sm font-medium text-stone-800" htmlFor="password">
            Password
          </label>
          <span className="text-xs text-stone-500">Contact an administrator to reset</span>
        </div>
        <input
          autoComplete="current-password"
          className="field"
          id="password"
          minLength={8}
          name="password"
          required
          type="password"
        />
      </div>
      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
          {error}
        </p>
      )}
      <button
        aria-busy={pending}
        className="primary-button w-full justify-center"
        disabled={pending}
        type="submit"
      >
        {pending ? (
          <LoaderCircle aria-hidden="true" className="animate-spin" size={17} />
        ) : (
          <LockKeyhole aria-hidden="true" size={17} strokeWidth={2} />
        )}
        {pending ? 'Signing in…' : 'Sign in securely'}
        {!pending && <ArrowRight aria-hidden="true" size={17} strokeWidth={2} />}
      </button>
    </form>
  )
}
