'use client'

import { useRef, useState, type FormEvent } from 'react'
import { CheckCircle2, LoaderCircle, PackageCheck, Plus, Truck, XCircle } from 'lucide-react'
import { useRouter } from 'next/navigation'
import type { OperationsData } from '@/backend/operations/data'
import { isWithinReturnWindow } from '@/domain/commerce/rules'
import { isSizeSystem, sizeSystemLabel } from '@/domain/catalog/sizing'
import { barangaysForCity, citiesForProvince, provinces } from '@/philippine-address-data'

type Order = OperationsData['customerOrders'][number]
type OrderReturns = OperationsData['customerReturns']
type Action = 'accept' | 'reject' | 'prepare' | 'handoff' | 'deliver' | 'cancel'

const money = (amount: number) =>
  new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' }).format(amount)

const date = (value: string) =>
  new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(value),
  )

const sizeLabel = (size: string, system: string | null) =>
  `${size}${isSizeSystem(system) ? ` (${sizeSystemLabel(system)})` : ''}`

export function CustomerOrdersView({
  orders,
  variants,
  couriers,
  role,
}: {
  orders: Order[]
  variants: OperationsData['variants']
  couriers: OperationsData['couriers']
  role: string
}) {
  const router = useRouter()
  const [pendingOrder, setPendingOrder] = useState('')
  const [error, setError] = useState('')
  const [addingTikTok, setAddingTikTok] = useState(false)
  const [tiktokProvince, setTiktokProvince] = useState('')
  const [tiktokCity, setTiktokCity] = useState('')
  const [tiktokLines, setTikTokLines] = useState([{ key: 0, variantId: variants[0]?.id ?? '' }])
  const pendingRef = useRef(false)
  const canReview = ['sales', 'manager', 'administrator'].includes(role)
  const canFulfill = ['inventory', 'manager', 'administrator'].includes(role)
  const canDeliver = canReview || role === 'inventory'

  async function createTikTokOrder(formElement: HTMLFormElement) {
    if (pendingRef.current) return
    pendingRef.current = true
    setPendingOrder('new-tiktok-order')
    setError('')
    const form = new FormData(formElement)
    const items = tiktokLines.map((line) => ({
      variantId: line.variantId,
      quantity: Number(form.get(`quantity-${line.key}`)),
    }))
    try {
      const response = await fetch('/api/app/operations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'customer-tiktok-order-create',
          externalReference: form.get('externalReference'),
          customerName: form.get('customerName'),
          customerEmail: form.get('customerEmail'),
          customerPhone: form.get('customerPhone'),
          recipientName: form.get('recipientName'),
          shippingPhone: form.get('shippingPhone'),
          province: form.get('province'),
          city: form.get('city'),
          barangay: form.get('barangay'),
          streetAddress: form.get('streetAddress'),
          postalCode: form.get('postalCode'),
          landmark: form.get('landmark'),
          paymentMethod: form.get('paymentMethod'),
          items,
        }),
      })
      const result = (await response.json()) as { error?: string }
      if (!response.ok) throw new Error(result.error ?? 'Unable to save this TikTok Shop order.')
      formElement.reset()
      setAddingTikTok(false)
      setTikTokLines([{ key: 0, variantId: variants[0]?.id ?? '' }])
      setTiktokProvince('')
      setTiktokCity('')
      router.refresh()
    } catch (createError) {
      setError(
        createError instanceof Error
          ? createError.message
          : 'Unable to save this TikTok Shop order.',
      )
    } finally {
      pendingRef.current = false
      setPendingOrder('')
    }
  }

  async function transition(order: Order, action: Action, fields: Record<string, string> = {}) {
    if (pendingRef.current) return
    pendingRef.current = true
    setPendingOrder(order.id)
    setError('')
    try {
      const response = await fetch('/api/app/operations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'customer-order-transition',
          orderId: order.id,
          orderAction: action,
          ...fields,
        }),
      })
      const result = (await response.json()) as { error?: string }
      if (!response.ok) throw new Error(result.error ?? 'Unable to update this customer order.')
      router.refresh()
    } catch (transitionError) {
      setError(
        transitionError instanceof Error
          ? transitionError.message
          : 'Unable to update this customer order.',
      )
    } finally {
      pendingRef.current = false
      setPendingOrder('')
    }
  }

  async function createReturn(
    order: Order,
    reason: string,
    items: Array<{ orderItemId: string; quantity: number }>,
    condition: string,
    customerMessage: string,
  ) {
    if (pendingRef.current) return
    if (!items.length) {
      setError('Enter a quantity for at least one item to record this return.')
      return
    }
    pendingRef.current = true
    setPendingOrder(order.id)
    setError('')
    try {
      const response = await fetch('/api/app/operations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'customer-return-create',
          orderId: order.id,
          reason,
          condition,
          customerMessage,
          items,
        }),
      })
      const result = (await response.json()) as { error?: string }
      if (!response.ok) throw new Error(result.error ?? 'Unable to record this return.')
      router.refresh()
    } catch (returnError) {
      setError(returnError instanceof Error ? returnError.message : 'Unable to record this return.')
    } finally {
      pendingRef.current = false
      setPendingOrder('')
    }
  }

  function submitWithFields(event: FormEvent<HTMLFormElement>, order: Order, action: Action) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    void transition(order, action, {
      reason: String(formData.get('reason') ?? ''),
      courierId: String(formData.get('courierId') ?? ''),
      courierName: String(formData.get('courierName') ?? ''),
      trackingNumber: String(formData.get('trackingNumber') ?? ''),
    })
  }

  return (
    <section className="surface">
      <header className="ops-order-list-heading">
        <div>
          <h2>Website &amp; TikTok orders</h2>
          <p>Review incoming orders, move them through fulfillment, and record courier handoff.</p>
        </div>
        <div className="ops-order-list-tools">
          <strong>{orders.length} recent</strong>
          {canReview && (
            <button
              className="secondary-button"
              disabled={!variants.length}
              onClick={() => setAddingTikTok(!addingTikTok)}
              type="button"
            >
              <Plus aria-hidden="true" size={15} /> Enter TikTok order
            </button>
          )}
        </div>
      </header>
      {error && (
        <p className="ops-order-error" role="alert">
          {error}
        </p>
      )}
      {addingTikTok && (
        <form
          className="ops-tiktok-order-form"
          onSubmit={(event) => {
            event.preventDefault()
            void createTikTokOrder(event.currentTarget)
          }}
        >
          <h3>Record a TikTok Shop order</h3>
          <p>
            Creates a pending-review order and reserves the selected stock. Inventory is deducted at
            courier handoff.
          </p>
          <div className="ops-tiktok-fields">
            <label>
              <span>TikTok order reference</span>
              <input maxLength={120} name="externalReference" placeholder="Auto-generated if blank" />
            </label>
            <label>
              <span>Customer name</span>
              <input maxLength={120} name="customerName" required />
            </label>
            <label>
              <span>Customer email</span>
              <input autoComplete="email" name="customerEmail" required type="email" />
            </label>
            <label>
              <span>Customer phone</span>
              <input autoComplete="tel" maxLength={40} name="customerPhone" required />
            </label>
            <label>
              <span>Province</span>
              <select
                autoComplete="address-level1"
                name="province"
                onChange={(event) => {
                  setTiktokProvince(event.target.value)
                  setTiktokCity('')
                }}
                required
                value={tiktokProvince}
              >
                <option value="">-- Province --</option>
                {provinces.map((province, index) => (
                  <option key={`${province.code}-${index}`} value={province.name}>
                    {province.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>City / municipality</span>
              <select
                autoComplete="address-level2"
                name="city"
                onChange={(event) => setTiktokCity(event.target.value)}
                required
                value={tiktokCity}
              >
                <option value="">-- City / Municipality --</option>
                {citiesForProvince(tiktokProvince).map((city, index) => (
                  <option key={`${city.code}-${index}`} value={city.name}>
                    {city.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span>Barangay</span>
              {barangaysForCity(tiktokProvince, tiktokCity).length ? (
                <select defaultValue="" name="barangay" required>
                  <option value="">-- Barangay --</option>
                  {barangaysForCity(tiktokProvince, tiktokCity).map((barangay, index) => (
                    <option key={`${barangay}-${index}`} value={barangay}>
                      {barangay}
                    </option>
                  ))}
                </select>
              ) : (
                <input maxLength={100} name="barangay" required />
              )}
            </label>
            <label className="ops-tiktok-address-wide">
              <span>Street address</span>
              <input autoComplete="street-address" name="streetAddress" required />
            </label>
            <label>
              <span>Postal code (optional)</span>
              <input autoComplete="postal-code" maxLength={20} name="postalCode" />
            </label>
            <label>
              <span>Landmark (optional)</span>
              <input maxLength={160} name="landmark" />
            </label>
            <label>
              <span>Payment method</span>
              <select name="paymentMethod">
                <option value="cod">Cash on Delivery</option>
                <option value="gcash">GCash</option>
                <option value="maya">Maya</option>
                <option value="maribank">MariBank</option>
              </select>
            </label>
          </div>
          <div className="ops-tiktok-recipient">
            <h4>Delivery recipient</h4>
            <div className="ops-tiktok-fields">
              <label>
                <span>Recipient name</span>
                <input autoComplete="name" maxLength={120} name="recipientName" required />
              </label>
              <label>
                <span>Delivery phone</span>
                <input autoComplete="tel" maxLength={40} name="shippingPhone" required />
              </label>
            </div>
          </div>
          <div className="ops-tiktok-lines">
            {tiktokLines.map((line, index) => (
              <div className="ops-tiktok-line" key={line.key}>
                <label>
                  <span>Item {index + 1} · variant</span>
                  <select
                    onChange={(event) =>
                      setTikTokLines((current) =>
                        current.map((item) =>
                          item.key === line.key ? { ...item, variantId: event.target.value } : item,
                        ),
                      )
                    }
                    value={line.variantId}
                  >
                    {variants.map((variant) => (
                      <option key={variant.id} value={variant.id}>
                        {variant.sku} · {variant.product} · {variant.color}/{variant.size} ·{' '}
                        {variant.available} available
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>Quantity</span>
                  <input
                    defaultValue="1"
                    max="99"
                    min="1"
                    name={`quantity-${line.key}`}
                    required
                    type="number"
                  />
                </label>
                {tiktokLines.length > 1 && (
                  <button
                    aria-label={`Remove item ${index + 1}`}
                    className="secondary-button"
                    onClick={() =>
                      setTikTokLines((current) => current.filter((item) => item.key !== line.key))
                    }
                    type="button"
                  >
                    <XCircle aria-hidden="true" size={15} />
                  </button>
                )}
              </div>
            ))}
            <button
              className="store-text-button"
              disabled={tiktokLines.length >= 20}
              onClick={() =>
                setTikTokLines((current) => [
                  ...current,
                  { key: Date.now(), variantId: variants[0]?.id ?? '' },
                ])
              }
              type="button"
            >
              <Plus aria-hidden="true" size={14} /> Add another variant
            </button>
          </div>
          <div className="ops-customer-order-actions">
            <button
              className="primary-button"
              disabled={pendingOrder === 'new-tiktok-order' || !variants.length}
              type="submit"
            >
              {pendingOrder === 'new-tiktok-order' ? (
                <LoaderCircle aria-hidden="true" className="animate-spin" size={15} />
              ) : (
                <CheckCircle2 aria-hidden="true" size={15} />
              )}
              {pendingOrder === 'new-tiktok-order' ? 'Saving order…' : 'Save as pending review'}
            </button>
            <button
              className="secondary-button"
              onClick={() => setAddingTikTok(false)}
              type="button"
            >
              Cancel
            </button>
          </div>
        </form>
      )}
      {orders.length ? (
        <div className="ops-customer-orders">
          {orders.map((order) => {
            const busy = pendingOrder === order.id
            return (
              <article
                className="ops-customer-order"
                id={`customer-order-${order.id}`}
                key={order.id}
              >
                <header className="ops-customer-order-heading">
                  <div>
                    <strong>{order.number}</strong>
                    <span>
                      {order.source === 'tiktok-shop' ? 'TikTok Shop' : 'Website'} ·{' '}
                      {date(order.createdAt)}
                    </span>
                  </div>
                  <div className="ops-customer-order-total">
                    <span className="ops-order-status" data-status={order.status}>
                      {order.status.replaceAll('_', ' ')}
                    </span>
                    <strong>{money(order.total)}</strong>
                  </div>
                </header>

                <div className="ops-customer-order-content">
                  <div className="ops-customer-order-lines">
                    {order.items.map((item) => (
                      <div key={item.id}>
                        <span>
                          {item.productName} · {item.color} /{' '}
                          {sizeLabel(item.size, item.sizeSystem)} · {item.sku} × {item.quantity}
                        </span>
                        <strong>{money(item.quantity * item.unitPrice)}</strong>
                      </div>
                    ))}
                    <p>
                      {order.paymentMethod.toUpperCase()} · payment{' '}
                      {order.paymentStatus.replaceAll('_', ' ')}
                    </p>
                    {order.refundAmount > 0 && (
                      <p className="ops-order-refund">
                        Refund due: {money(order.refundAmount)}
                        {order.refundReference ? ` · Ref ${order.refundReference}` : ''}
                      </p>
                    )}
                  </div>
                  <address className="ops-customer-order-address">
                    <strong>
                      {order.recipientName} · {order.shippingPhone}
                    </strong>
                    <span>
                      {order.streetAddress}, {order.barangay}, {order.city}, {order.province}
                      {order.postalCode ? ` ${order.postalCode}` : ''}
                    </span>
                    {order.landmark && <span>Landmark: {order.landmark}</span>}
                    <span>
                      {order.customerName} · {order.customerEmail}
                    </span>
                    {order.courierName && (
                      <span>
                        Courier: {order.courierName}
                        {order.trackingNumber ? ` · ${order.trackingNumber}` : ''}
                      </span>
                    )}
                  </address>
                </div>

                <div className="ops-customer-order-actions">
                  {order.status === 'pending_review' && canReview && (
                    <>
                      <button
                        className="primary-button"
                        disabled={busy}
                        onClick={() => void transition(order, 'accept')}
                        type="button"
                      >
                        {busy ? (
                          <LoaderCircle aria-hidden="true" className="animate-spin" size={15} />
                        ) : (
                          <CheckCircle2 aria-hidden="true" size={15} />
                        )}
                        Accept order
                      </button>
                      <details className="ops-order-action-details">
                        <summary>
                          <XCircle aria-hidden="true" size={15} /> Reject
                        </summary>
                        <form onSubmit={(event) => submitWithFields(event, order, 'reject')}>
                          <label>
                            <span>Reason</span>
                            <input maxLength={300} name="reason" required />
                          </label>
                          <button className="secondary-button" disabled={busy} type="submit">
                            {busy && (
                              <LoaderCircle aria-hidden="true" className="animate-spin" size={15} />
                            )}
                            Confirm rejection
                          </button>
                        </form>
                      </details>
                    </>
                  )}
                  {order.status === 'accepted' && canFulfill && (
                    <button
                      className="primary-button"
                      disabled={busy}
                      onClick={() => void transition(order, 'prepare')}
                      type="button"
                    >
                      {busy ? (
                        <LoaderCircle aria-hidden="true" className="animate-spin" size={15} />
                      ) : (
                        <PackageCheck aria-hidden="true" size={15} />
                      )}
                      Start preparing
                    </button>
                  )}
                  {order.status === 'preparing' && canFulfill && (
                    <details className="ops-order-action-details" open>
                      <summary>
                        <Truck aria-hidden="true" size={15} /> Hand off to courier
                      </summary>
                      <form onSubmit={(event) => submitWithFields(event, order, 'handoff')}>
                        <label>
                          <span>Courier</span>
                          {couriers.length ? (
                            <select
                              defaultValue={couriers.find((courier) => courier.isDefault)?.id ?? couriers[0]?.id ?? ''}
                              name="courierId"
                              required
                            >
                              {couriers.map((courier) => (
                                <option
                                  disabled={!courier.active}
                                  key={courier.id}
                                  value={courier.id}
                                >
                                  {courier.name}
                                  {courier.active ? '' : ' (inactive)'}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              autoComplete="organization"
                              maxLength={120}
                              name="courierName"
                              placeholder="Courier name"
                              required
                            />
                          )}
                        </label>
                        <label>
                          <span>Tracking number</span>
                          <input
                            maxLength={160}
                            name="trackingNumber"
                            placeholder="Leave blank to auto-generate"
                          />
                        </label>
                        <button className="primary-button" disabled={busy} type="submit">
                          {busy && (
                            <LoaderCircle aria-hidden="true" className="animate-spin" size={15} />
                          )}
                          Confirm handoff
                        </button>
                      </form>
                    </details>
                  )}
                  {order.status === 'in_transit' && canDeliver && (
                    <button
                      className="primary-button"
                      disabled={busy}
                      onClick={() => void transition(order, 'deliver')}
                      type="button"
                    >
                      {busy ? (
                        <LoaderCircle aria-hidden="true" className="animate-spin" size={15} />
                      ) : (
                        <CheckCircle2 aria-hidden="true" size={15} />
                      )}
                      Mark delivered
                    </button>
                  )}
                  {['pending_review', 'accepted', 'preparing'].includes(order.status) &&
                    canReview && (
                      <details className="ops-order-action-details">
                        <summary>
                          <XCircle aria-hidden="true" size={15} /> Cancel order
                        </summary>
                        <form onSubmit={(event) => submitWithFields(event, order, 'cancel')}>
                          <label>
                            <span>Cancellation reason</span>
                            <input maxLength={300} name="reason" required />
                          </label>
                          <button className="secondary-button" disabled={busy} type="submit">
                            {busy && (
                              <LoaderCircle aria-hidden="true" className="animate-spin" size={15} />
                            )}
                            Confirm cancellation
                          </button>
                        </form>
                      </details>
                    )}
                  {order.status === 'delivered' && order.deliveredAt && (
                    <>
                      <span className="ops-delivery-date">
                        Delivered {date(order.deliveredAt)} · returns{' '}
                        {isWithinReturnWindow(order.deliveredAt, new Date())
                          ? 'eligible for 7 days'
                          : 'window closed'}
                      </span>
                      {isWithinReturnWindow(order.deliveredAt, new Date()) && canReview && (
                        <details className="ops-order-action-details">
                          <summary>Record return</summary>
                          <form
                            onSubmit={(event) => {
                              event.preventDefault()
                              const form = new FormData(event.currentTarget)
                              const items = order.items
                                .map((item) => ({
                                  orderItemId: item.id,
                                  quantity: Number(form.get(`return-${item.id}`) ?? 0),
                                }))
                                .filter((item) => item.quantity > 0)
                              void createReturn(
                                order,
                                String(form.get('reason') ?? ''),
                                items,
                                String(form.get('condition') ?? 'other'),
                                String(form.get('customerMessage') ?? ''),
                              )
                            }}
                          >
                            <label>
                              <span>Reason</span>
                              <input maxLength={500} name="reason" required />
                            </label>
                            <label>
                              <span>Item condition</span>
                              <select defaultValue="other" name="condition">
                                <option value="new">New / unused</option>
                                <option value="damaged">Damaged</option>
                                <option value="wrong_item">Wrong item</option>
                                <option value="scam">Scam / counterfeit</option>
                                <option value="missing_parts">Missing parts</option>
                                <option value="other">Other</option>
                              </select>
                            </label>
                            <label>
                              <span>Message from customer (optional)</span>
                              <input maxLength={500} name="customerMessage" />
                            </label>
                            {order.items.map((item) => (
                              <label key={item.id}>
                                <span>
                                  {item.productName} · {item.color}/
                                  {sizeLabel(item.size, item.sizeSystem)} (max {item.quantity})
                                </span>
                                <input
                                  defaultValue="0"
                                  max={item.quantity}
                                  min={0}
                                  name={`return-${item.id}`}
                                  type="number"
                                />
                              </label>
                            ))}
                            <button className="secondary-button" disabled={busy} type="submit">
                              {busy && (
                                <LoaderCircle
                                  aria-hidden="true"
                                  className="animate-spin"
                                  size={15}
                                />
                              )}
                              Create return record
                            </button>
                          </form>
                        </details>
                      )}
                    </>
                  )}
                  {busy && (
                    <span className="ops-order-saving" role="status">
                      Saving order update…
                    </span>
                  )}
                </div>
              </article>
            )
          })}
        </div>
      ) : (
        <div className="ops-order-empty">
          <PackageCheck aria-hidden="true" size={21} />
          <strong>No website or TikTok orders yet</strong>
          <span>New customer checkouts and manually entered TikTok orders will appear here.</span>
        </div>
      )}
    </section>
  )
}

export function CustomerReturnsView({ returns, role }: { returns: OrderReturns; role: string }) {
  const router = useRouter()
  const [pendingId, setPendingId] = useState('')
  const [error, setError] = useState('')
  const lock = useRef(false)
  const canDecide = ['sales', 'manager', 'administrator'].includes(role)
  const canInspect = ['inventory', 'manager'].includes(role)

  async function submit(
    formElement: HTMLFormElement,
    returnRecord: OrderReturns[number],
    action: string,
    decision?: 'approve' | 'decline',
  ) {
    if (lock.current) return
    lock.current = true
    setPendingId(returnRecord.id)
    setError('')
    const form = new FormData(formElement)
    const items = returnRecord.items.map((item) => ({
      returnItemId: item.id,
      received: Number(form.get(`received-${item.id}`) ?? 0),
      resalable: Number(form.get(`resalable-${item.id}`) ?? 0),
      conditionNotes: String(form.get(`notes-${item.id}`) ?? ''),
    }))
    try {
      const response = await fetch('/api/app/operations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: `customer-return-${action}`,
          returnId: returnRecord.id,
          decision,
          note: form.get('note'),
          items,
          refundAmount: Number(form.get('refundAmount')),
          refundReference: form.get('refundReference'),
        }),
      })
      const result = (await response.json()) as { error?: string }
      if (!response.ok) throw new Error(result.error ?? 'Unable to update this return.')
      router.refresh()
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Unable to update this return.')
    } finally {
      lock.current = false
      setPendingId('')
    }
  }

  async function simpleAction(
    returnRecord: OrderReturns[number],
    action: 'advance' | 'receive',
    nextStatus?: string,
  ) {
    if (lock.current) return
    lock.current = true
    setPendingId(returnRecord.id)
    setError('')
    try {
      const response = await fetch('/api/app/operations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: `customer-return-${action}`,
          returnId: returnRecord.id,
          nextStatus,
        }),
      })
      const result = (await response.json()) as { error?: string }
      if (!response.ok) throw new Error(result.error ?? 'Unable to update this return.')
      router.refresh()
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Unable to update this return.')
    } finally {
      lock.current = false
      setPendingId('')
    }
  }

  return (
    <section className="surface">
      <header className="ops-order-list-heading">
        <div>
          <h2>Customer returns</h2>
          <p>
            Sales decides and records manual refunds; Inventory inspects and restocks only resalable
            units.
          </p>
        </div>
        <strong>{returns.length} recent</strong>
      </header>
      {error && (
        <p className="ops-order-error" role="alert">
          {error}
        </p>
      )}
      {returns.length ? (
        returns.map((item) => {
          const busy = pendingId === item.id
          const refundCap = item.items.reduce(
            (sum, line) => sum + line.quantityApproved * line.unitPrice,
            0,
          )
          const returnChain = [
            'approved',
            'picked_up',
            'in_transit_to_port',
            'in_transit',
            'heading_to_destination',
            'out_for_return',
          ]
          const chainIndex = returnChain.indexOf(item.status)
          const nextStep =
            chainIndex >= 0 && chainIndex < returnChain.length - 1
              ? returnChain[chainIndex + 1]
              : null
          return (
            <article className="ops-customer-order" id={`return-${item.id}`} key={item.id}>
              <header className="ops-customer-order-heading">
                <div>
                  <strong>
                    {item.number} · {item.orderNumber}
                  </strong>
                  <span>
                    {date(item.requestedAt)} · {item.condition.replaceAll('_', ' ')} ·{' '}
                    {item.resolution} · {item.reason}
                  </span>
                </div>
                <span className="ops-order-status" data-status={item.status}>
                  {item.status.replaceAll('_', ' ')}
                </span>
              </header>
              <div className="ops-customer-order-lines">
                {item.items.map((line) => (
                  <div key={line.id}>
                    <span>
                      {line.productName} · {line.color}/{line.size} · requested{' '}
                      {line.quantityRequested}, approved {line.quantityApproved}, received{' '}
                      {line.quantityReceived}, resalable {line.quantityResalable}
                    </span>
                    <strong>{money(line.quantityApproved * line.unitPrice)}</strong>
                  </div>
                ))}
              </div>
              {item.decisionNote && (
                <p className="ops-delivery-date">Decision: {item.decisionNote}</p>
              )}
              {item.customerMessage && (
                <p className="ops-delivery-date">Customer message: {item.customerMessage}</p>
              )}
              <div className="ops-customer-order-actions">
                {item.status === 'pending_review' && canDecide && (
                  <form className="ops-return-decision-form">
                    <label>
                      <span>Decision note</span>
                      <input maxLength={300} name="note" />
                    </label>
                    <button
                      className="primary-button"
                      disabled={busy}
                      onClick={(event) =>
                        void submit(event.currentTarget.form!, item, 'decision', 'approve')
                      }
                      type="button"
                    >
                      {busy && (
                        <LoaderCircle aria-hidden="true" className="animate-spin" size={15} />
                      )}
                      Approve return
                    </button>
                    <button
                      className="secondary-button"
                      disabled={busy}
                      onClick={(event) =>
                        void submit(event.currentTarget.form!, item, 'decision', 'decline')
                      }
                      type="button"
                    >
                      {busy && (
                        <LoaderCircle aria-hidden="true" className="animate-spin" size={15} />
                      )}
                      Decline return
                    </button>
                  </form>
                )}
                {['approved', 'partially_received'].includes(item.status) && canInspect && (
                  <details className="ops-order-action-details">
                    <summary>
                      <PackageCheck aria-hidden="true" size={15} /> Inspect received items
                    </summary>
                    <form
                      onSubmit={(event) => {
                        event.preventDefault()
                        void submit(event.currentTarget, item, 'inspection')
                      }}
                    >
                      {item.items
                        .filter((line) => line.quantityReceived < line.quantityApproved)
                        .map((line) => {
                          const remaining = line.quantityApproved - line.quantityReceived
                          return (
                            <div className="ops-return-inspection-line" key={line.id}>
                              <strong>
                                {line.productName} · {line.color}/{line.size} · {remaining}{' '}
                                remaining
                              </strong>
                              <label>
                                <span>Received now</span>
                                <input
                                  defaultValue={remaining}
                                  max={remaining}
                                  min={0}
                                  name={`received-${line.id}`}
                                  type="number"
                                />
                              </label>
                              <label>
                                <span>Resalable now</span>
                                <input
                                  defaultValue={remaining}
                                  max={remaining}
                                  min={0}
                                  name={`resalable-${line.id}`}
                                  type="number"
                                />
                              </label>
                              <label>
                                <span>Condition notes</span>
                                <input maxLength={500} name={`notes-${line.id}`} />
                              </label>
                            </div>
                          )
                        })}
                      <button className="primary-button" disabled={busy} type="submit">
                        {busy && (
                          <LoaderCircle aria-hidden="true" className="animate-spin" size={15} />
                        )}
                        Save inspection
                      </button>
                    </form>
                  </details>
                )}
                {item.status === 'awaiting_refund' && canDecide && (
                  <form
                    className="ops-return-refund-form"
                    onSubmit={(event) => {
                      event.preventDefault()
                      void submit(event.currentTarget, item, 'refund')
                    }}
                  >
                    <span>
                      Maximum item refund {money(refundCap)}; refund is entered and sent manually.
                    </span>
                    <label>
                      <span>Refund amount</span>
                      <input
                        max={refundCap}
                        min="0.01"
                        name="refundAmount"
                        required
                        step="0.01"
                        type="number"
                      />
                    </label>
                    <label>
                      <span>Manual refund reference</span>
                      <input maxLength={160} name="refundReference" required />
                    </label>
                    <button className="primary-button" disabled={busy} type="submit">
                      {busy && (
                        <LoaderCircle aria-hidden="true" className="animate-spin" size={15} />
                      )}
                      Record manual refund
                    </button>
                  </form>
                )}
                {busy && (
                  <span className="ops-order-saving" role="status">
                    Saving return update…
                  </span>
                )}
                {item.status === 'refunded' && (
                  <span className="ops-delivery-date">
                    Refund {money(item.refundAmount)} · ref {item.refundReference}
                  </span>
                )}
              </div>
              {(canInspect || canDecide) && (
                <div className="ops-customer-order-actions">
                  {nextStep && (
                    <button
                      className="secondary-button"
                      disabled={busy}
                      onClick={() => void simpleAction(item, 'advance', nextStep)}
                      type="button"
                    >
                      Advance to {nextStep.replaceAll('_', ' ')}
                    </button>
                  )}
                  {canInspect && (
                    <button
                      className="primary-button"
                      disabled={busy}
                      onClick={() => void simpleAction(item, 'receive')}
                      type="button"
                    >
                      Received → restock
                    </button>
                  )}
                </div>
              )}
            </article>
          )
        })
      ) : (
        <div className="ops-order-empty">
          <strong>No customer returns recorded</strong>
          <span>Returns are recorded by staff within 7 days of delivery.</span>
        </div>
      )}
    </section>
  )
}
