'use client'

import { ArrowRight, LoaderCircle, LockKeyhole } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'

export function AccountAccessForm() {
  const router = useRouter()
  const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [profileRequired, setProfileRequired] = useState(false)
  const [profileEmail, setProfileEmail] = useState('')
  const [verificationMessage, setVerificationMessage] = useState('')
  const [verificationEmail, setVerificationEmail] = useState('')
  const pendingRef = useRef(false)

  async function submit(formData: FormData) {
    if (pendingRef.current) return
    pendingRef.current = true
    setPending(true)
    setError('')
    setVerificationMessage('')
    setVerificationEmail('')
    const completingProfile = profileRequired
    const email = completingProfile ? profileEmail : String(formData.get('email') ?? '').trim()
    try {
      const response = await fetch(
        completingProfile
          ? '/api/customer/profile/complete'
          : `/api/customer/${mode === 'sign-in' ? 'login' : 'signup'}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(
            completingProfile
              ? {
                  fullName: formData.get('fullName'),
                  phone: formData.get('phone'),
                }
              : {
                  email,
                  password: formData.get('password'),
                  ...(mode === 'sign-up'
                    ? {
                        fullName: formData.get('fullName'),
                        phone: formData.get('phone'),
                      }
                    : {}),
                },
          ),
        },
      )
      const result = (await response.json()) as {
        error?: string
        authenticated?: boolean
        profileRequired?: boolean
        verificationRequired?: boolean
      }
      if (result.verificationRequired) {
        setVerificationEmail(email)
        setVerificationMessage(
          result.error ??
            (mode === 'sign-up'
              ? 'Check your inbox and spam folder for a verification link. You can request another email below.'
              : 'Verify your email before signing in.'),
        )
        return
      }
      if (!response.ok) throw new Error(result.error ?? 'Unable to continue.')
      if (result.profileRequired) {
        setProfileRequired(true)
        setProfileEmail(email)
        setVerificationMessage('')
        return
      }
      if (completingProfile || (mode === 'sign-up' && result.authenticated)) {
        router.replace('/e-com/account')
        router.refresh()
        return
      }
      if (mode === 'sign-up') throw new Error('The sign-up response did not confirm the next step.')
      router.replace('/e-com/account')
      router.refresh()
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Unable to continue.')
    } finally {
      pendingRef.current = false
      setPending(false)
    }
  }

  async function resendVerification() {
    if (pendingRef.current || !verificationEmail) return
    pendingRef.current = true
    setPending(true)
    setError('')
    try {
      const response = await fetch('/api/customer/resend-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: verificationEmail }),
      })
      const result = (await response.json()) as { error?: string; message?: string }
      if (!response.ok) throw new Error(result.error ?? 'Unable to resend the verification email.')
      setVerificationMessage(
        result.message ?? 'If this address needs verification, a confirmation email will be sent.',
      )
    } catch (resendError) {
      setError(
        resendError instanceof Error
          ? resendError.message
          : 'Unable to resend the verification email.',
      )
    } finally {
      pendingRef.current = false
      setPending(false)
    }
  }

  return (
    <form action={submit} className="store-access-form">
      {profileRequired && (
        <p className="store-form-success" role="status">
          Your account is signed in as {profileEmail}. Add your name and mobile number to finish
          setting up customer access.
        </p>
      )}
      {(mode === 'sign-up' || profileRequired) && (
        <>
          <label>
            <span>Full name</span>
            <input autoComplete="name" maxLength={120} name="fullName" required />
          </label>
          <label>
            <span>Mobile number</span>
            <input autoComplete="tel" maxLength={40} name="phone" required type="tel" />
          </label>
        </>
      )}
      {!profileRequired && (
        <>
          <label>
            <span>Email</span>
            <input autoComplete="username" name="email" required spellCheck={false} type="email" />
          </label>
          <label>
            <span>Password</span>
            <input
              autoComplete={mode === 'sign-up' ? 'new-password' : 'current-password'}
              minLength={mode === 'sign-up' ? 8 : undefined}
              name="password"
              required
              type="password"
            />
          </label>
        </>
      )}
      {error && (
        <p className="store-form-error" role="alert">
          {error}
        </p>
      )}
      {verificationMessage && (
        <p className="store-form-success" role="status">
          {verificationMessage}
        </p>
      )}
      {verificationEmail && (
        <button
          className="store-text-button"
          disabled={pending}
          onClick={resendVerification}
          type="button"
        >
          {pending ? 'Sending…' : 'Resend verification email'}
        </button>
      )}
      <button className="store-primary-button" disabled={pending} type="submit">
        {pending ? (
          <LoaderCircle aria-hidden="true" className="animate-spin" size={17} />
        ) : (
          <LockKeyhole size={17} />
        )}
        {pending
          ? 'Please wait…'
          : profileRequired
            ? 'Save customer profile'
            : mode === 'sign-in'
              ? 'Sign in'
              : 'Create account'}
        {!pending && <ArrowRight aria-hidden="true" size={17} />}
      </button>
      {!profileRequired && (
        <button
          className="store-text-button"
          onClick={() => {
            setMode(mode === 'sign-in' ? 'sign-up' : 'sign-in')
            setError('')
            setVerificationMessage('')
            setVerificationEmail('')
          }}
          type="button"
        >
          {mode === 'sign-in' ? 'New here? Create an account' : 'Already have an account? Sign in'}
        </button>
      )}
    </form>
  )
}
