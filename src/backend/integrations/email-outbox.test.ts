import { describe, expect, it, vi } from 'vitest'
import { processEmailOutboxBatch, type EmailSender } from './email-outbox'

type OutboxRow = {
  email_id: number
  to_email: string
  subject: string
  body_text: string
  template: string
  attempts: number
}

function row(overrides: Partial<OutboxRow> = {}): OutboxRow {
  return {
    email_id: 1,
    to_email: 'customer@example.test',
    subject: 'Order update',
    body_text: 'Your order moved.',
    template: 'order-status',
    attempts: 0,
    ...overrides,
  }
}

function setupTx(rows: OutboxRow[]) {
  const statements: { query: string; values: unknown[] }[] = []
  const tx = vi.fn(async (strings: TemplateStringsArray, ...values: unknown[]) => {
    const query = strings.join(' ').replace(/\s+/g, ' ').trim()
    statements.push({ query, values })
    return query.startsWith('select ') ? rows : []
  })
  return { tx: tx as never, statements }
}

describe('email outbox worker', () => {
  it('claims due rows with row locks and marks them simulated by default', async () => {
    const { tx, statements } = setupTx([row(), row({ email_id: 2 })])
    const result = await processEmailOutboxBatch(tx)

    expect(result).toEqual({ processed: 2, simulated: 2, sent: 0, failed: 0 })
    expect(statements[0].query).toContain('for update skip locked')
    expect(statements[0].query).toContain("status = 'queued'")
    const updates = statements.filter((item) => item.query.startsWith('update public.email_outbox'))
    expect(updates).toHaveLength(2)
    expect(updates[0].query).toContain("status = 'simulated'")
    expect(updates[0].values).toEqual([1, 1])
  })

  it('sends once and records provider message metadata', async () => {
    const { tx, statements } = setupTx([row({ attempts: 1 })])
    const send: EmailSender = vi.fn(async () => ({
      provider: 'test-email',
      providerMessageId: 'msg-123',
    }))
    const result = await processEmailOutboxBatch(tx, { send })

    expect(result).toEqual({ processed: 1, simulated: 0, sent: 1, failed: 0 })
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 1,
        toEmail: 'customer@example.test',
        template: 'order-status',
        attempts: 2,
      }),
    )
    const update = statements.find((item) => item.query.startsWith('update public.email_outbox'))
    expect(update?.query).toContain("status = 'sent'")
    expect(update?.values).toContain('msg-123')
  })

  it('records a retry time and safe error without leaking sender failures', async () => {
    const { tx, statements } = setupTx([row()])
    const send: EmailSender = vi.fn(async () => {
      throw new Error('SMTP password=super-secret')
    })
    const result = await processEmailOutboxBatch(tx, { send })

    expect(result).toEqual({ processed: 1, simulated: 0, sent: 0, failed: 1 })
    const update = statements.find((item) => item.query.startsWith('update public.email_outbox'))
    expect(update?.query).toContain("status = 'failed'")
    expect(update?.query).toContain('Email delivery failed.')
    expect(update?.query).not.toContain('super-secret')
    expect(update?.values).not.toContain('super-secret')
    expect(update?.query).toContain("interval '1 second'")
    expect(update?.values).toContain(60)
  })

  it('stops retrying after the maximum attempt count', async () => {
    const { tx, statements } = setupTx([row({ attempts: 4 })])
    const send: EmailSender = vi.fn(async () => {
      throw new Error('provider unavailable')
    })
    const result = await processEmailOutboxBatch(tx, { send })

    expect(result).toEqual({ processed: 1, simulated: 0, sent: 0, failed: 1 })
    const update = statements.find((item) => item.query.startsWith('update public.email_outbox'))
    expect(update?.query).toContain('next_attempt_at = null')
    expect(update?.values).toContain(5)
  })
})
