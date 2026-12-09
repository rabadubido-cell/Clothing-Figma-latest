'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'
import { LoaderCircle, LogOut, MapPin, PackageCheck, Plus } from 'lucide-react'
import { isSizeSystem, sizeSystemLabel } from '@/domain/catalog/sizing'
import { StoreThemeToggle } from './StoreThemeToggle'

type Customer = { fullName: string; email: string; phone: string }
type AccountData = {
  addresses: Array<{
    id: string
    label: string
    recipientName: string
    phone: string
    province: string
    city: string
    barangay: string
    streetAddress: string
    postalCode: string | null
    landmark: string | null
    isDefault: boolean
  }>
  orders: Array<{
    id: string
    number: string
    status: string
    total: number
    createdAt: string
    courierName: string | null
    trackingNumber: string | null
    items: Array<{
      productName: string
      sku: string
      size: string
      sizeSystem: string | null
      color: string
      quantity: number
      unitPrice: number
    }>
  }>
}

const money = (value: number) =>
  new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' }).format(value)

export function CustomerAccount({
  customer,
  data,
  placedOrder,
}: {
  customer: Customer
  data: AccountData
  placedOrder: string
}) {
  const router = useRouter()
  const [addingAddress, setAddingAddress] = useState(false)
  const [pending, setPending] = useState(false)
  const [logoutPending, setLogoutPending] = useState(false)
  const [editingProfile, setEditingProfile] = useState(false)
  const [profilePending, setProfilePending] = useState(false)
  const [profile, setProfile] = useState(customer)
  const [profileError, setProfileError] = useState('')
  const [profileSuccess, setProfileSuccess] = useState('')
  const [profileFieldErrors, setProfileFieldErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const pendingRef = useRef(false)
  const logoutRef = useRef(false)
  const profilePendingRef = useRef(false)

  async function saveAddress(formData: FormData) {
    if (pendingRef.current) return
    pendingRef.current = true
    setPending(true)
    setError('')
    try {
      const response = await fetch('/api/customer/addresses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          label: formData.get('label'),
          recipientName: formData.get('recipientName'),
          phone: formData.get('phone'),
          province: formData.get('province'),
          city: formData.get('city'),
          barangay: formData.get('barangay'),
          streetAddress: formData.get('streetAddress'),
          postalCode: formData.get('postalCode'),
          landmark: formData.get('landmark'),
          isDefault: formData.get('isDefault') === 'on',
        }),
      })
      const result = (await response.json()) as { error?: string }
      if (!response.ok) throw new Error(result.error ?? 'Unable to save this address.')
      setAddingAddress(false)
      router.refresh()
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save this address.')
    } finally {
      pendingRef.current = false
      setPending(false)
    }
  }

  async function signOut() {
    if (logoutRef.current) return
    logoutRef.current = true
    setLogoutPending(true)
    try {
      const response = await fetch('/api/customer/logout', { method: 'POST' })
      if (!response.ok) throw new Error('Unable to sign out. Try again.')
      router.replace('/login?next=/e-com/account')
      router.refresh()
    } catch (logoutError) {
      setError(logoutError instanceof Error ? logoutError.message : 'Unable to sign out.')
      logoutRef.current = false
      setLogoutPending(false)
    }
  }

  async function saveProfile(formData: FormData) {
    if (profilePendingRef.current) return
    profilePendingRef.current = true
    setProfilePending(true)
    setProfileError('')
    setProfileSuccess('')
    setProfileFieldErrors({})
    try {
      const response = await fetch('/api/customer/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: formData.get('fullName'),
          phone: formData.get('phone'),
        }),
      })
      const result = (await response.json()) as {
        result?: { fullName: string; phone: string }
        error?: { message?: string; fields?: Record<string, string> }
      }
      if (!response.ok || !result.result) {
        setProfileFieldErrors(result.error?.fields ?? {})
        throw new Error(result.error?.message ?? 'Unable to save your profile.')
      }
      setProfile({ ...profile, ...result.result })
      setEditingProfile(false)
      setProfileSuccess('Your display name and phone number were updated.')
    } catch (saveError) {
      setProfileError(
        saveError instanceof Error ? saveError.message : 'Unable to save your profile.',
      )
    } finally {
      profilePendingRef.current = false
      setProfilePending(false)
    }
  }

  return (
    <div className="storefront">
      <header className="store-header">
        <Link className="store-wordmark" href="/e-com">
          THREADLINE
        </Link>
        <nav aria-label="Store navigation" className="store-nav">
          <Link href="/e-com/shop">Shop</Link>
          <Link href="/e-com/shop#about">About</Link>
          <Link aria-current="page" href="/e-com/account">
            Account
          </Link>
        </nav>
        <div className="store-header-actions">
          <StoreThemeToggle />
          <Link className="store-bag" href="/e-com/checkout">
            Bag
          </Link>
        </div>
      </header>
      <main className="store-account-main">
        <div className="store-account-heading">
          <div>
            <h1>Your account</h1>
            <p>
              {profile.fullName} · {profile.email}
            </p>
          </div>
          <button
            className="store-outline-button"
            disabled={logoutPending}
            onClick={signOut}
            type="button"
          >
            {logoutPending ? (
              <LoaderCircle aria-hidden="true" className="animate-spin" size={16} />
            ) : (
              <LogOut aria-hidden="true" size={16} />
            )}
            {logoutPending ? 'Signing out…' : 'Sign out'}
          </button>
        </div>
        {placedOrder && (
          <p className="store-form-success" role="status">
            Order {placedOrder} was placed. Its current status is shown below.
          </p>
        )}
        {error && (
          <p className="store-form-error" role="alert">
            {error}
          </p>
        )}

        <section aria-labelledby="account-profile-title" className="store-account-section">
          <div className="store-account-section-heading">
            <div>
              <h2 id="account-profile-title">Profile information</h2>
              <p>Email address stays with your sign-in account.</p>
            </div>
            <button
              className="store-outline-button"
              onClick={() => {
                setEditingProfile((current) => !current)
                setProfileError('')
                setProfileSuccess('')
              }}
              type="button"
            >
              {editingProfile ? 'Cancel' : 'Edit profile'}
            </button>
          </div>
          {profileSuccess && (
            <p className="store-form-success" role="status">
              {profileSuccess}
            </p>
          )}
          {profileError && (
            <p className="store-form-error" role="alert">
              {profileError}
            </p>
          )}
          {editingProfile ? (
            <form action={saveProfile} className="store-profile-form">
              <label>
                <span>Display name</span>
                <input
                  aria-describedby={profileFieldErrors.fullName ? 'profile-name-error' : undefined}
                  autoComplete="name"
                  defaultValue={profile.fullName}
                  maxLength={120}
                  name="fullName"
                  required
                />
                {profileFieldErrors.fullName && (
                  <small className="store-form-field-error" id="profile-name-error">
                    {profileFieldErrors.fullName}
                  </small>
                )}
              </label>
              <label>
                <span>Phone number</span>
                <input
                  aria-describedby={profileFieldErrors.phone ? 'profile-phone-error' : undefined}
                  autoComplete="tel"
                  defaultValue={profile.phone}
                  maxLength={40}
                  name="phone"
                  required
                  type="tel"
                />
                {profileFieldErrors.phone && (
                  <small className="store-form-field-error" id="profile-phone-error">
                    {profileFieldErrors.phone}
                  </small>
                )}
              </label>
              <label>
                <span>Email address</span>
                <input disabled value={profile.email} />
              </label>
              <button className="store-primary-button" disabled={profilePending} type="submit">
                {profilePending && (
                  <LoaderCircle aria-hidden="true" className="animate-spin" size={16} />
                )}
                {profilePending ? 'Saving…' : 'Save profile'}
              </button>
            </form>
          ) : (
            <dl className="store-profile-summary">
              <div>
                <dt>Display name</dt>
                <dd>{profile.fullName}</dd>
              </div>
              <div>
                <dt>Phone number</dt>
                <dd>{profile.phone}</dd>
              </div>
              <div>
                <dt>Email address</dt>
                <dd>{profile.email}</dd>
              </div>
            </dl>
          )}
          <Link className="store-text-link" href="/e-com/account/wishlist">
            View saved styles
          </Link>
        </section>

        <section className="store-account-section">
          <div className="store-account-section-heading">
            <div>
              <h2>Order history</h2>
              <p>Order updates and courier details entered by the shop appear here.</p>
            </div>
            <Link className="store-text-link" href="/e-com/shop">
              Continue shopping
            </Link>
          </div>
          {data.orders.length ? (
            <div className="store-order-list">
              {data.orders.map((order) => (
                <article className="store-order" key={order.id}>
                  <div className="store-order-heading">
                    <div>
                      <strong>{order.number}</strong>
                      <span>{new Date(order.createdAt).toLocaleDateString('en-PH')}</span>
                    </div>
                    <span className="store-order-status">{order.status.replaceAll('_', ' ')}</span>
                  </div>
                  <div className="store-order-items">
                    {order.items.map((item) => (
                      <div key={`${order.id}-${item.sku}`}>
                        <span>
                          {item.productName} · {item.color} / {item.size}
                          {isSizeSystem(item.sizeSystem)
                            ? ` (${sizeSystemLabel(item.sizeSystem)})`
                            : ''}{' '}
                          × {item.quantity}
                        </span>
                        <strong>{money(item.unitPrice * item.quantity)}</strong>
                      </div>
                    ))}
                  </div>
                  <div className="store-order-footer">
                    <span>Total</span>
                    <strong>{money(order.total)}</strong>
                  </div>
                  {(order.courierName || order.trackingNumber) && (
                    <p className="store-tracking">
                      <PackageCheck aria-hidden="true" size={16} />
                      {[order.courierName, order.trackingNumber].filter(Boolean).join(' · ')}
                    </p>
                  )}
                  {order.status === 'delivered' && (
                    <p className="store-return-note">
                      For help with an order, contact the shop within 7 days of delivery.
                    </p>
                  )}
                </article>
              ))}
            </div>
          ) : (
            <div className="store-account-empty">
              <PackageCheck aria-hidden="true" size={21} />
              <strong>No orders yet</strong>
              <span>Your orders will appear here after checkout.</span>
            </div>
          )}
        </section>

        <section className="store-account-section">
          <div className="store-account-section-heading">
            <div>
              <h2>Delivery addresses</h2>
              <p>{customer.phone}</p>
            </div>
            <button
              className="store-outline-button"
              onClick={() => setAddingAddress(!addingAddress)}
              type="button"
            >
              <Plus aria-hidden="true" size={16} /> {addingAddress ? 'Close form' : 'Add address'}
            </button>
          </div>
          {addingAddress && (
            <form action={saveAddress} className="store-address-form">
              <label>
                <span>Address label</span>
                <input defaultValue="Home" maxLength={50} name="label" required />
              </label>
              <label>
                <span>Recipient name</span>
                <input autoComplete="name" name="recipientName" required />
              </label>
              <label>
                <span>Phone</span>
                <input autoComplete="tel" name="phone" required type="tel" />
              </label>
              <label>
                <span>Province</span>
                <input autoComplete="address-level1" name="province" required />
              </label>
              <label>
                <span>City / municipality</span>
                <input autoComplete="address-level2" name="city" required />
              </label>
              <label>
                <span>Barangay</span>
                <input name="barangay" required />
              </label>
              <label className="store-address-wide">
                <span>Street address</span>
                <input autoComplete="street-address" name="streetAddress" required />
              </label>
              <label>
                <span>Postal code (optional)</span>
                <input autoComplete="postal-code" name="postalCode" />
              </label>
              <label>
                <span>Landmark (optional)</span>
                <input name="landmark" />
              </label>
              <label className="store-address-default">
                <input name="isDefault" type="checkbox" /> Make this my default address
              </label>
              <button
                className="store-primary-button store-address-submit"
                disabled={pending}
                type="submit"
              >
                {pending ? (
                  <LoaderCircle aria-hidden="true" className="animate-spin" size={16} />
                ) : (
                  <MapPin aria-hidden="true" size={16} />
                )}
                {pending ? 'Saving…' : 'Save address'}
              </button>
            </form>
          )}
          {data.addresses.length ? (
            <div className="store-address-list">
              {data.addresses.map((address) => (
                <article className="store-address" key={address.id}>
                  <MapPin aria-hidden="true" size={17} />
                  <div>
                    <strong>
                      {address.label}
                      {address.isDefault ? ' · Default' : ''}
                    </strong>
                    <span>
                      {address.recipientName} · {address.phone}
                    </span>
                    <span>
                      {address.streetAddress}, {address.barangay}, {address.city},{' '}
                      {address.province}
                      {address.postalCode ? ` ${address.postalCode}` : ''}
                    </span>
                    {address.landmark && <span>Landmark: {address.landmark}</span>}
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="store-account-empty">
              <MapPin aria-hidden="true" size={21} />
              <strong>No saved addresses</strong>
              <span>Add a delivery address to make checkout quicker.</span>
            </div>
          )}
        </section>
      </main>
    </div>
  )
}
