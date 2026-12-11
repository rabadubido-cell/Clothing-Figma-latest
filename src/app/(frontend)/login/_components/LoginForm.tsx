'use client'

import { type FormEvent, useRef, useState } from 'react'
import { ArrowRight, LoaderCircle, LockKeyhole } from 'lucide-react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'

export function LoginForm() {
  const router = useRouter()
  const search = useSearchParams()
  const next = search.get('next') ?? ''
  const verification = search.get('verification')
  const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in')
  const [error, setError] = useState(verification === 'failed' ? 'That verification link could not be used. Request a new one or sign in.' : '')
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState(false)
  const pendingRef = useRef(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pendingRef.current) return
    pendingRef.current = true
    setPending(true)
    setError('')
    setMessage('')
    const formData = new FormData(event.currentTarget)
    const email = String(formData.get('email') ?? '').trim()
    const password = String(formData.get('password') ?? '')
    let leaving = false
    try {
      if (mode === 'sign-up') {
        const response = await fetch('/api/customer/signup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email,
            password,
            fullName: formData.get('fullName'),
            phone: formData.get('phone'),
          }),
        })
        const result = (await response.json()) as {
          error?: string
          authenticated?: boolean
          verificationRequired?: boolean
          profileRequired?: boolean
        }
        if (result.verificationRequired) {
          setMessage('Check your email to confirm your account, then sign in. You can resend the confirmation email below.')
          return
        }
        if (!response.ok) throw new Error(result.error ?? 'Unable to create the account.')
        leaving = true
        router.replace(result.profileRequired ? '/e-com/account' : (next.startsWith('/') ? next : '/e-com/account'))
        router.refresh()
        return
      }

      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, next: next || undefined }),
      })
      const result = (await response.json()) as { error?: string; redirect?: string; verificationRequired?: boolean }
      if (!response.ok) {
        if (result.verificationRequired) setMessage(result.error ?? 'Verify your email before signing in.')
        throw new Error(result.error ?? 'Unable to sign in. Try again.')
      }
      leaving = true
      router.replace(result.redirect ?? '/e-com/account')
      router.refresh()
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Unable to sign in. Try again.')
    } finally {
      if (!leaving) {
        pendingRef.current = false
        setPending(false)
      }
    }
  }

  async function resendVerification(formData: FormData) {
    const email = String(formData.get('email') ?? '').trim()
    if (!email) return
    setPending(true)
    setError('')
    try {
      const response = await fetch('/api/customer/resend-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      })
      const result = (await response.json()) as { error?: string; message?: string }
      if (!response.ok) throw new Error(result.error ?? 'Unable to resend verification.')
      setMessage(result.message ?? 'If this address needs verification, a confirmation email will be sent.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to resend verification.')
    } finally {
      setPending(false)
    }
  }

  return (
    <form className="mt-9 space-y-5" onSubmit={submit}>
      {mode === 'sign-up' && (
        <>
          <div>
            <label className="mb-2 block text-sm font-medium text-stone-800" htmlFor="fullName">Full name</label>
            <input autoComplete="name" className="field" id="fullName" name="fullName" required />
          </div>
          <div>
            <label className="mb-2 block text-sm font-medium text-stone-800" htmlFor="phone">Mobile number</label>
            <input autoComplete="tel" className="field" id="phone" name="phone" required type="tel" />
          </div>
        </>
      )}
      <div>
        <label className="mb-2 block text-sm font-medium text-stone-800" htmlFor="email">Email</label>
        <input autoComplete="email" className="field" id="email" name="email" placeholder="you@example.com" required type="email" />
      </div>
      <div>
        <div className="mb-2 flex items-center justify-between">
          <label className="text-sm font-medium text-stone-800" htmlFor="password">Password</label>
          {mode === 'sign-in' ? (
            <Link className="text-xs text-stone-500 underline-offset-4 hover:underline" href="/forgot-password">Forgot password?</Link>
          ) : (
            <span className="text-xs text-stone-500">At least 8 characters</span>
          )}
        </div>
        <input autoComplete={mode === 'sign-up' ? 'new-password' : 'current-password'} className="field" id="password" minLength={8} name="password" required type="password" />
      </div>
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>}
      {message && <p className="rounded-lg bg-stone-100 px-3 py-2 text-sm text-stone-700" role="status">{message}</p>}
      <button aria-busy={pending} className="primary-button w-full justify-center" disabled={pending} type="submit">
        {pending ? <LoaderCircle aria-hidden="true" className="animate-spin" size={17} /> : <LockKeyhole aria-hidden="true" size={17} strokeWidth={2} />}
        {pending ? 'Please wait…' : mode === 'sign-in' ? 'Sign in' : 'Create account'}
        {!pending && <ArrowRight aria-hidden="true" size={17} strokeWidth={2} />}
      </button>
      <div className="flex items-center justify-between gap-3 text-sm">
        <button className="text-stone-600 underline-offset-4 hover:underline" onClick={() => { setMode(mode === 'sign-in' ? 'sign-up' : 'sign-in'); setError(''); setMessage('') }} type="button">
          {mode === 'sign-in' ? 'New here? Create an account' : 'Already have an account? Sign in'}
        </button>
        {message ? (
          <button
            className="text-stone-600 underline-offset-4 hover:underline"
            onClick={(event) => {
              const form = event.currentTarget.form
              if (form) void resendVerification(new FormData(form))
            }}
            type="button"
          >
            Resend confirmation
          </button>
        ) : null}
      </div>
    </form>
  )
}
