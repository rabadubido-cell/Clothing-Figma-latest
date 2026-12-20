import { createHmac, timingSafeEqual } from 'node:crypto'
import { sql } from '@/lib/db'

export const dynamic = 'force-dynamic'

type Provider = 'tiktok-shop' | 'payment' | 'courier'

function webhookSecret(provider: Provider) {
  if (provider === 'tiktok-shop') return process.env.TIKTOK_SHOP_WEBHOOK_SECRET
  if (provider === 'payment') return process.env.PAYMENT_WEBHOOK_SECRET
  return process.env.COURIER_WEBHOOK_SECRET
}

function validSignature(rawBody: string, header: string | null, secret: string, timestamp: string) {
  if (!header) return false
  const provided = header.startsWith('sha256=') ? header.slice(7) : header
  const expected = createHmac('sha256', secret)
    .update(`${timestamp}.${rawBody}`)
    .digest('hex')
  const providedBuffer = Buffer.from(provided, 'utf8')
  const expectedBuffer = Buffer.from(expected, 'utf8')
  return (
    providedBuffer.length === expectedBuffer.length &&
    timingSafeEqual(providedBuffer, expectedBuffer)
  )
}

function timestampToleranceSeconds() {
  const value = Number(process.env.WEBHOOK_TOLERANCE_SECONDS)
  return Number.isInteger(value) && value > 0 ? Math.min(value, 3600) : 300
}

function validTimestamp(timestamp: string | null) {
  if (!timestamp || !/^\d{1,12}$/.test(timestamp)) return false
  const seconds = Number(timestamp)
  const toleranceMs = timestampToleranceSeconds() * 1000
  return Math.abs(Date.now() - seconds * 1000) <= toleranceMs
}

const paymentStatuses: Record<string, string> = {
  'payment.paid': 'paid',
  'payment.failed': 'failed',
  'payment.refund_pending': 'refund_pending',
  'payment.refunded': 'refunded',
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ provider: string }> },
) {
  const { provider } = await params
  if (!['tiktok-shop', 'payment', 'courier'].includes(provider)) {
    return Response.json({ error: 'Unknown integration provider.' }, { status: 404 })
  }
  const secret = webhookSecret(provider as Provider)
  if (!secret) {
    return Response.json(
      { error: 'Webhook secret is not configured for this provider.' },
      { status: 503 },
    )
  }

  const rawBody = await request.text()
  const timestamp =
    request.headers.get('x-threadline-timestamp') ?? request.headers.get('x-webhook-timestamp')
  if (!validTimestamp(timestamp)) {
    return Response.json({ error: 'Webhook timestamp is missing or stale.' }, { status: 401 })
  }
  const signature =
    request.headers.get('x-threadline-signature') ?? request.headers.get('x-webhook-signature')
  if (!validSignature(rawBody, signature, secret, timestamp!)) {
    return Response.json({ error: 'Invalid webhook signature.' }, { status: 401 })
  }

  let payload: Record<string, unknown>
  try {
    const parsed: unknown = JSON.parse(rawBody)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error()
    payload = parsed as Record<string, unknown>
  } catch {
    return Response.json({ error: 'Webhook body must be a JSON object.' }, { status: 400 })
  }

  const externalEventId =
    typeof payload.externalEventId === 'string' ? payload.externalEventId.trim() : ''
  const eventType = typeof payload.eventType === 'string' ? payload.eventType.trim() : ''
  if (!externalEventId || !eventType || externalEventId.length > 200 || eventType.length > 120) {
    return Response.json(
      { error: 'Webhook payload requires externalEventId and eventType.' },
      { status: 400 },
    )
  }

  try {
    const result = await sql.begin(async (tx) => {
      const inserted = await tx<{ event_id: number }[]>`
        insert into public.integration_webhook_events
          (provider, external_event_id, event_type, payload, signature_valid, status)
        values (
          ${provider}, ${externalEventId}, ${eventType}, ${jsonb(payload)}, true, 'received'
        )
        on conflict (provider, external_event_id) do nothing
        returning event_id
      `
      if (!inserted[0]) {
        const [{ status } = {}] = await tx`
          select status from public.integration_webhook_events
          where event_id = (select max(event_id) from public.integration_webhook_events where provider = ${provider} and external_event_id = ${externalEventId})
        `
        return { duplicate: true, status: status ?? 'processed' }
      }
      const eventId = inserted[0].event_id

      try {
        if (provider === 'payment') {
          const mp = paymentStatuses[eventType]
          if (!mp) throw new Error(`Unsupported payment event: ${eventType}`)
          const reference =
            typeof payload.providerPaymentId === 'string'
              ? payload.providerPaymentId.trim()
              : typeof payload.externalReference === 'string'
                ? payload.externalReference.trim()
                : ''
          if (!reference) throw new Error('Payment event requires a reference.')
          const updated = await tx<{ payment_id: number; order_id: number }[]>`
            update public.payment_transactions pt
            set status = ${mp}, updated_at = now()
            where pt.provider_payment_id = ${reference}
               or pt.order_id in (
                 select order_id from public.customer_orders where order_number = ${reference}
               )
            returning pt.payment_id, pt.order_id
          `
          if (!updated.length) throw new Error('No matching payment transaction.')
          const orderPaymentStatus =
            mp === 'paid'
              ? 'paid'
              : mp === 'refund_pending'
                ? 'refund_due'
                : mp === 'refunded'
                  ? 'refunded'
                  : null
          if (orderPaymentStatus) {
            await tx`
              update public.customer_orders
              set payment_status = ${orderPaymentStatus}, updated_at = now()
              where order_id = any(${updated.map((row) => row.order_id)})
            `
          }
        } else if (provider === 'courier') {
          const shipmentStatus =
            eventType === 'shipment.in_transit'
              ? 'in_transit'
              : eventType === 'shipment.delivered'
                ? 'delivered'
                : eventType === 'shipment.cancelled'
                  ? 'cancelled'
                  : null
          if (!shipmentStatus) throw new Error(`Unsupported courier event: ${eventType}`)
          const reference =
            typeof payload.externalShipmentId === 'string'
              ? payload.externalShipmentId.trim()
              : typeof payload.trackingNumber === 'string'
                ? payload.trackingNumber.trim()
                : typeof payload.externalReference === 'string'
                  ? payload.externalReference.trim()
                  : typeof payload.orderNumber === 'string'
                    ? payload.orderNumber.trim()
                    : ''
          if (!reference) throw new Error('Courier event requires a shipment reference.')
          const shipments = await tx<{ shipment_id: number; order_id: number }[]>`
            select s.shipment_id, s.order_id
            from public.shipments s
            left join public.customer_orders o on o.order_id = s.order_id
            where s.external_shipment_id = ${reference}
               or s.tracking_number = ${reference}
               or o.order_number = ${reference}
            order by s.shipment_id desc
            limit 1
            for update of s
          `
          const shipment = shipments[0]
          if (!shipment) throw new Error('No matching shipment.')
          await tx`
            update public.shipments
            set status = ${shipmentStatus}, updated_at = now()
            where shipment_id = ${shipment.shipment_id}
          `
          await tx`
            insert into public.shipment_events (shipment_id, status, description, raw_payload)
            values (
              ${shipment.shipment_id}, ${shipmentStatus},
              ${`Courier webhook: ${eventType}`}, ${jsonb(payload)}
            )
          `
          if (shipmentStatus === 'delivered') {
            await tx`
              update public.customer_orders
              set status = 'delivered', delivered_at = now(), status_updated_at = now(), updated_at = now()
              where order_id = ${shipment.order_id} and status = 'in_transit'
            `
          }
        }
        await tx`
          update public.integration_webhook_events
          set status = 'processed', attempts = attempts + 1, processed_at = now(),
              next_attempt_at = null, error = null
          where event_id = ${eventId}
        `
        return { duplicate: false, status: 'processed' }
      } catch (processingError) {
        const message =
          processingError instanceof Error ? processingError.message.slice(0, 300) : 'Processing failed.'
        await tx`
          update public.integration_webhook_events
          set status = 'failed', attempts = attempts + 1, error = ${message},
              processed_at = now(), next_attempt_at = now() + interval '5 minutes'
          where event_id = ${eventId}
        `
        return { duplicate: false, status: 'failed', error: message }
      }
    })
    return Response.json({ ok: true, ...result })
  } catch (error) {
    console.error('Webhook processing failed:', error)
    return Response.json({ error: 'Unable to process webhook.' }, { status: 500 })
  }
}

function jsonb(value: Record<string, unknown>) {
  return sql.json(value)
}
