'use client'

import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, LoaderCircle, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react'
import type { StoreProduct } from '@/backend/storefront/data'
import {
  displayedSize,
  isSizeSystem,
  sizeSystemLabel,
  type SizeSystem,
} from '@/domain/catalog/sizing'
import { getPhilippineCities, philippineProvinces } from '@/domain/commerce/philippines-geography'
import { barangaysForCity } from '@/philippine-address-data'
import { StoreThemeToggle } from './StoreThemeToggle'

type BagItem = { variantId: string; quantity: number; sizeSystem?: SizeSystem }
type Address = {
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
}
type ShippingOption = { province: string; provinceKey: string; zone: string; fee: number }
type NewAddress = {
  label: string
  recipientName: string
  phone: string
  province: string
  city: string
  barangay: string
  streetAddress: string
  postalCode: string
  landmark: string
}
const BAG_KEY = 'threadline-customer-bag'
const money = (value: number) =>
  new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' }).format(value)

export function CheckoutPanel({
  catalog,
  addresses,
  shippingOptions,
  customer,
}: {
  catalog: StoreProduct[]
  addresses: Address[]
  shippingOptions: ShippingOption[]
  customer: { fullName: string; email: string; phone: string }
}) {
  const [bag, setBag] = useState<BagItem[]>([])
  const [ready, setReady] = useState(false)
  const [useNewAddress, setUseNewAddress] = useState(addresses.length === 0)
  const [addressId, setAddressId] = useState(
    addresses.find((address) => address.isDefault)?.id ?? addresses[0]?.id ?? '',
  )
  const [newAddress, setNewAddress] = useState<NewAddress>({
    label: 'Home',
    recipientName: customer.fullName,
    phone: customer.phone,
    province: '',
    city: '',
    barangay: '',
    streetAddress: '',
    postalCode: '',
    landmark: '',
  })
  const [paymentMethod, setPaymentMethod] = useState('cod')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [complete, setComplete] = useState<{ number: string; total: number } | null>(null)
  const pendingRef = useRef(false)

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(BAG_KEY)
      const parsed = saved ? (JSON.parse(saved) as BagItem[]) : []
      setBag(
        Array.isArray(parsed)
          ? parsed.filter(
              (item) =>
                item &&
                typeof item.variantId === 'string' &&
                Number.isInteger(item.quantity) &&
                item.quantity > 0 &&
                (item.sizeSystem === undefined || isSizeSystem(item.sizeSystem)),
            )
          : [],
      )
    } catch (readError) {
      if (!(readError instanceof DOMException) && !(readError instanceof SyntaxError))
        throw readError
      setError('Your saved bag could not be read. You can continue shopping and add items again.')
    }
    setReady(true)
  }, [])

  const lines = useMemo(
    () =>
      bag
        .map((item) => {
          const product = catalog.find((entry) =>
            entry.variants.some((variant) => variant.id === item.variantId),
          )
          const variant = product?.variants.find((entry) => entry.id === item.variantId)
          return product && variant
            ? {
                product,
                variant,
                quantity: item.quantity,
                sizeSystem: item.sizeSystem,
                displayedSize: displayedSize(
                  variant.size,
                  variant.sizeSystem as SizeSystem,
                  variant.equivalents,
                  item.sizeSystem ?? (variant.sizeSystem as SizeSystem),
                ),
              }
            : null
        })
        .filter((line): line is NonNullable<typeof line> => line !== null),
    [bag, catalog],
  )
  const subtotal = lines.reduce((sum, line) => sum + line.variant.price * line.quantity, 0)
  const address = addresses.find((item) => item.id === addressId)
  const province = useNewAddress ? newAddress.province : (address?.province ?? '')
  const cityOptions = getPhilippineCities(newAddress.province)
  const shipping = shippingOptions.find(
    (option) => option.province.toLowerCase() === province.trim().toLowerCase(),
  )

  function persist(next: BagItem[]) {
    setBag(next)
    window.localStorage.setItem(BAG_KEY, JSON.stringify(next))
  }

  function updateQuantity(variantId: string, quantity: number) {
    const line = lines.find((item) => item.variant.id === variantId)
    if (!line) return
    const next =
      quantity <= 0
        ? bag.filter((item) => item.variantId !== variantId)
        : bag.map((item) =>
            item.variantId === variantId
              ? { ...item, quantity: Math.min(quantity, line.variant.available) }
              : item,
          )
    persist(next)
  }

  async function placeOrder(formData: FormData) {
    if (pendingRef.current || !lines.length) return
    if (!shipping) {
      setError(
        'There is no configured shipping rate for this province yet. Choose an eligible province or contact the shop.',
      )
      return
    }
    pendingRef.current = true
    setPending(true)
    setError('')
    try {
      const response = await fetch('/api/customer/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          addressId: useNewAddress ? null : addressId,
          ...(useNewAddress ? { address: newAddress } : {}),
          items: lines.map((line) => ({
            variantId: line.variant.id,
            quantity: line.quantity,
            sizeSystem: line.sizeSystem,
          })),
          paymentMethod: formData.get('paymentMethod'),
        }),
      })
      const result = (await response.json()) as {
        error?: string
        result?: { number: string; total: number }
      }
      if (!response.ok || !result.result)
        throw new Error(result.error ?? 'Unable to place your order.')
      window.localStorage.removeItem(BAG_KEY)
      setBag([])
      setComplete(result.result)
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Unable to place your order.')
    } finally {
      pendingRef.current = false
      setPending(false)
    }
  }

  if (!ready) {
    return (
      <main className="store-account-page">
        <p role="status">Loading your bag…</p>
      </main>
    )
  }

  if (complete) {
    return (
      <main className="store-account-page">
        <div className="store-access-header">
          <Link className="store-wordmark" href="/e-com">
            THREADLINE
          </Link>
          <StoreThemeToggle />
        </div>
        <section className="store-access-card store-checkout-complete" role="status">
          <ShoppingBag aria-hidden="true" size={28} />
          <h1>Order received</h1>
          <p>
            {complete.number} is waiting for the shop to review. Your total is{' '}
            {money(complete.total)}.
          </p>
          <div className="store-complete-actions">
            <Link className="store-primary-button" href="/e-com/account">
              View your order
            </Link>
            <Link className="store-text-link" href="/e-com/shop">
              Continue shopping
            </Link>
          </div>
        </section>
      </main>
    )
  }

  return (
    <div className="storefront">
      <header className="store-header">
        <Link className="store-wordmark" href="/e-com">
          THREADLINE
        </Link>
        <nav aria-label="Store navigation" className="store-nav">
          <Link href="/e-com/shop">Shop</Link>
          <Link href="/e-com/account">Account</Link>
        </nav>
        <div className="store-header-actions">
          <StoreThemeToggle />
          <Link className="store-bag" href="/e-com/account">
            Signed in
          </Link>
        </div>
      </header>
      <main className="store-checkout-main">
        <Link className="store-back-link" href="/e-com/shop">
          <ArrowLeft aria-hidden="true" size={15} /> Continue shopping
        </Link>
        <h1>Checkout</h1>
        {error && (
          <p className="store-form-error" role="alert">
            {error}
          </p>
        )}
        {!lines.length ? (
          <section className="store-account-empty">
            <ShoppingBag aria-hidden="true" size={22} />
            <strong>Your bag is empty</strong>
            <span>Add an available size from the catalog to get started.</span>
            <Link className="store-text-link" href="/e-com/shop">
              Browse styles
            </Link>
          </section>
        ) : (
          <form action={placeOrder} className="store-checkout-layout">
            <div className="store-checkout-details">
              <section className="store-account-section">
                <div className="store-account-section-heading">
                  <div>
                    <h2>Delivery address</h2>
                    <p>{customer.email}</p>
                  </div>
                  {addresses.length > 0 && (
                    <button
                      className="store-text-button"
                      onClick={() => setUseNewAddress(!useNewAddress)}
                      type="button"
                    >
                      {useNewAddress ? 'Use saved address' : 'Enter a new address'}
                    </button>
                  )}
                </div>
                {!useNewAddress && addresses.length > 0 ? (
                  <div className="store-checkout-addresses">
                    {addresses.map((saved) => (
                      <label
                        className="store-checkout-address"
                        data-selected={addressId === saved.id}
                        key={saved.id}
                      >
                        <input
                          checked={addressId === saved.id}
                          name="addressChoice"
                          onChange={() => setAddressId(saved.id)}
                          type="radio"
                        />
                        <span>
                          <strong>
                            {saved.label}
                            {saved.isDefault ? ' · Default' : ''}
                          </strong>
                          <span>
                            {saved.recipientName} · {saved.phone}
                          </span>
                          <span>
                            {saved.streetAddress}, {saved.barangay}, {saved.city}, {saved.province}
                          </span>
                        </span>
                      </label>
                    ))}
                  </div>
                ) : (
                  <div className="store-address-form">
                    <label>
                      <span>Address label</span>
                      <input
                        maxLength={50}
                        onChange={(event) =>
                          setNewAddress({ ...newAddress, label: event.target.value })
                        }
                        required
                        value={newAddress.label}
                      />
                    </label>
                    <label>
                      <span>Recipient name</span>
                      <input
                        autoComplete="name"
                        onChange={(event) =>
                          setNewAddress({ ...newAddress, recipientName: event.target.value })
                        }
                        required
                        value={newAddress.recipientName}
                      />
                    </label>
                    <label>
                      <span>Phone</span>
                      <input
                        autoComplete="tel"
                        onChange={(event) =>
                          setNewAddress({ ...newAddress, phone: event.target.value })
                        }
                        required
                        type="tel"
                        value={newAddress.phone}
                      />
                    </label>
                    <label>
                      <span>Province / area</span>
                      <select
                        autoComplete="address-level1"
                        onChange={(event) =>
                          setNewAddress({
                            ...newAddress,
                            province: event.target.value,
                            city: '',
                          })
                        }
                        required
                        value={newAddress.province}
                      >
                        <option value="">Choose province or area</option>
                        {shippingOptions.map((option) => (
                          <option key={option.provinceKey} value={option.province}>
                            {philippineProvinces.find((area) => area.name === option.province)
                              ?.label ?? option.province}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      <span>City / municipality</span>
                      <select
                        autoComplete="address-level2"
                        disabled={!cityOptions.length}
                        onChange={(event) =>
                          setNewAddress({ ...newAddress, city: event.target.value })
                        }
                        required
                        value={newAddress.city}
                      >
                        <option value="">
                          {newAddress.province
                            ? 'Choose city / municipality'
                            : 'Choose province first'}
                        </option>
                        {cityOptions.map((city) => (
                          <option key={city} value={city}>
                            {city}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      <span>Barangay</span>
                      {barangaysForCity(newAddress.province, newAddress.city).length ? (
                        <select
                          onChange={(event) =>
                            setNewAddress({ ...newAddress, barangay: event.target.value })
                          }
                          required
                          value={newAddress.barangay}
                        >
                          <option value="">Choose barangay</option>
                          {barangaysForCity(newAddress.province, newAddress.city).map(
                            (barangay) => (
                              <option key={barangay} value={barangay}>
                                {barangay}
                              </option>
                            ),
                          )}
                        </select>
                      ) : (
                        <input
                          onChange={(event) =>
                            setNewAddress({ ...newAddress, barangay: event.target.value })
                          }
                          required
                          value={newAddress.barangay}
                        />
                      )}
                    </label>
                    <label className="store-address-wide">
                      <span>Street address</span>
                      <input
                        autoComplete="street-address"
                        onChange={(event) =>
                          setNewAddress({ ...newAddress, streetAddress: event.target.value })
                        }
                        required
                        value={newAddress.streetAddress}
                      />
                    </label>
                    <label>
                      <span>Postal code (optional)</span>
                      <input
                        autoComplete="postal-code"
                        onChange={(event) =>
                          setNewAddress({ ...newAddress, postalCode: event.target.value })
                        }
                        value={newAddress.postalCode}
                      />
                    </label>
                    <label>
                      <span>Landmark (optional)</span>
                      <input
                        onChange={(event) =>
                          setNewAddress({ ...newAddress, landmark: event.target.value })
                        }
                        value={newAddress.landmark}
                      />
                    </label>
                  </div>
                )}
              </section>

              <section className="store-account-section">
                <div className="store-account-section-heading">
                  <div>
                    <h2>Payment</h2>
                    <p>Transfers are verified manually by the shop.</p>
                  </div>
                </div>
                <label className="store-payment-choice">
                  <span>Payment method</span>
                  <select
                    name="paymentMethod"
                    onChange={(event) => setPaymentMethod(event.target.value)}
                    value={paymentMethod}
                  >
                    <option value="cod">Cash on Delivery</option>
                    <option value="gcash">GCash transfer</option>
                    <option value="maya">Maya transfer</option>
                    <option value="maribank">MariBank transfer</option>
                  </select>
                </label>
                {paymentMethod !== 'cod' && (
                  <p className="store-payment-note">
                    The shop will contact you with transfer instructions. Your order remains pending
                    until payment is manually verified.
                  </p>
                )}
              </section>
            </div>

            <aside className="store-checkout-summary">
              <h2>Your bag</h2>
              <div className="store-checkout-lines">
                {lines.map(({ product, variant: item, quantity, displayedSize: selectedSize }) => (
                  <article className="store-checkout-line" key={item.id}>
                    <div className="store-checkout-line-info">
                      <strong>{product.name}</strong>
                      <span>
                        {item.color} · {selectedSize.label}
                        {selectedSize.system !== 'one_size'
                          ? ` (${sizeSystemLabel(selectedSize.system)})`
                          : ''}{' '}
                        · {money(item.price)}
                      </span>
                      {quantity > item.available && (
                        <span className="store-line-warning">
                          Only {item.available} currently available
                        </span>
                      )}
                    </div>
                    <div className="store-quantity">
                      <button
                        aria-label={`Decrease ${product.name} quantity`}
                        onClick={() => updateQuantity(item.id, quantity - 1)}
                        type="button"
                      >
                        <Minus size={13} />
                      </button>
                      <span>{quantity}</span>
                      <button
                        aria-label={`Increase ${product.name} quantity`}
                        disabled={quantity >= item.available}
                        onClick={() => updateQuantity(item.id, quantity + 1)}
                        type="button"
                      >
                        <Plus size={13} />
                      </button>
                      <button
                        aria-label={`Remove ${product.name} from bag`}
                        className="store-remove-line"
                        onClick={() => updateQuantity(item.id, 0)}
                        type="button"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                    <strong className="store-line-total">{money(item.price * quantity)}</strong>
                  </article>
                ))}
              </div>
              <div className="store-total-row">
                <span>Subtotal</span>
                <strong>{money(subtotal)}</strong>
              </div>
              <div className="store-total-row">
                <span>Shipping{shipping ? ` · ${shipping.zone}` : ''}</span>
                <strong>{shipping ? money(shipping.fee) : 'Rate unavailable'}</strong>
              </div>
              <div className="store-total-row store-grand-total">
                <span>Total</span>
                <strong>{money(subtotal + (shipping?.fee ?? 0))}</strong>
              </div>
              {!shipping && (
                <p className="store-shipping-warning">
                  {shippingOptions.length
                    ? 'A shipping rate is not configured for this province. Select a covered province or contact the shop.'
                    : 'Shipping rates are not configured yet. The shop cannot accept checkout until a zone rate is added.'}
                </p>
              )}
              <button
                className="store-primary-button store-place-order"
                disabled={
                  pending ||
                  !shipping ||
                  lines.some((line) => line.quantity > line.variant.available)
                }
                type="submit"
              >
                {pending ? (
                  <LoaderCircle aria-hidden="true" className="animate-spin" size={17} />
                ) : (
                  <ShoppingBag aria-hidden="true" size={17} />
                )}
                {pending ? 'Placing order…' : 'Place order'}
              </button>
              <p className="store-tax-note">
                Prices include tax. Shipping is calculated from your configured delivery zone.
              </p>
            </aside>
          </form>
        )}
      </main>
    </div>
  )
}
