'use client'

import { Check, ChevronRight, LoaderCircle, ShieldCheck, UserRound } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'

type Profile = { id: string; name: string; role: string }

const roleLabels: Record<string, string> = {
  administrator: 'Administrator',
  inventory: 'Inventory Staff',
  manager: 'Manager / Owner',
  procurement: 'Procurement Staff',
  production: 'Production / Warehouse Staff',
  sales: 'Sales Staff',
}

const accessSummary: Record<string, string> = {
  administrator: 'Complete system management, operational controls, users, and roles',
  inventory: 'Products, stock, production, warehouses, planning, and scanning',
  manager: 'Executive reporting with read-only cross-functional visibility',
  procurement: 'Suppliers, purchase orders, planning, receiving, and warehouse visibility',
  production: 'Products, stock, production, warehouses, reports, and scanning',
  sales: 'Product and stock visibility, sales, returns, scanning, and sales reports',
}

export function ProfileAccessMenu({
  profiles,
  user,
}: {
  profiles: Profile[]
  user: Profile & { automaticAccess: boolean }
}) {
  const router = useRouter()
  const detailsRef = useRef<HTMLDetailsElement>(null)
  const [pending, setPending] = useState('')
  const [error, setError] = useState('')

  async function changeProfile(userId?: string) {
    setPending(userId ?? 'default')
    setError('')
    try {
      const response = await fetch('/api/app/access', {
        method: userId ? 'POST' : 'DELETE',
        headers: userId ? { 'Content-Type': 'application/json' } : undefined,
        body: userId ? JSON.stringify({ userId }) : undefined,
      })
      const result = (await response.json()) as { error?: string }
      if (!response.ok) throw new Error(result.error ?? 'Unable to change workspace access.')
      detailsRef.current?.removeAttribute('open')
      router.push('/dashboard')
      router.refresh()
    } catch (changeError) {
      setError(
        changeError instanceof Error ? changeError.message : 'Unable to change workspace access.',
      )
    } finally {
      setPending('')
    }
  }

  const initials = user.name
    .split(' ')
    .map((part) => part[0])
    .slice(0, 2)
    .join('')

  return (
    <details className="profile-access" ref={detailsRef}>
      <summary aria-label="Open profile and access menu" className="user-avatar">
        {initials}
      </summary>
      <div className="profile-access-menu" role="menu">
        <div className="profile-access-current">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-slate-900 text-xs font-semibold text-white">
            {initials}
          </span>
          <div className="min-w-0">
            <strong>{user.name}</strong>
            <span>{roleLabels[user.role] ?? user.role}</span>
          </div>
          <ShieldCheck className="ml-auto shrink-0 text-teal-700" size={18} />
        </div>
        <div className="profile-access-summary">
          <span>Current access</span>
          <p>{accessSummary[user.role] ?? 'Role-based workspace access'}</p>
        </div>
        <div className="profile-access-list">
          <p>Switch profile</p>
          {profiles.map((profile) => (
            <button
              data-profile-id={profile.id}
              disabled={Boolean(pending)}
              key={profile.id}
              onClick={() => void changeProfile(profile.id)}
              role="menuitem"
              type="button"
            >
              <UserRound size={16} />
              <span>
                <strong>{profile.name}</strong>
                <small>{roleLabels[profile.role] ?? profile.role}</small>
              </span>
              {pending === profile.id ? (
                <LoaderCircle className="ml-auto animate-spin" size={15} />
              ) : profile.id === user.id ? (
                <Check className="ml-auto text-teal-700" size={15} />
              ) : (
                <ChevronRight className="ml-auto text-slate-300" size={15} />
              )}
            </button>
          ))}
        </div>
        <button
          className="profile-access-default"
          disabled={Boolean(pending)}
          onClick={() => void changeProfile()}
          type="button"
        >
          {pending === 'default' ? <LoaderCircle className="animate-spin" size={15} /> : null}
          Use default workspace access
        </button>
        {error && <p className="form-error mx-3 mb-3">{error}</p>}
      </div>
    </details>
  )
}
