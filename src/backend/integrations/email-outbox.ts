import type { TransactionSql } from 'postgres'

export type EmailMessage = {
  id: number
  toEmail: string
  subject: string
  bodyText: string
  template: string
  attempts: number
}

export type EmailSender = (
  message: EmailMessage,
) => Promise<{ provider: string; providerMessageId: string }>

export type EmailOutboxResult = {
  processed: number
  simulated: number
  sent: number
  failed: number
}

type OutboxRow = {
  email_id: number
  to_email: string
  subject: string
  body_text: string
  template: string
  attempts: number
}

const DEFAULT_BATCH_LIMIT = 25
const MAX_ATTEMPTS = 5
const RETRY_BASE_SECONDS = 60

export async function processEmailOutboxBatch(
  tx: TransactionSql,
  options: { limit?: number; send?: EmailSender } = {},
): Promise<EmailOutboxResult> {
  const limit = Math.min(Math.max(Math.trunc(options.limit ?? DEFAULT_BATCH_LIMIT), 1), 100)
  const rows = await tx<OutboxRow[]>`
    select email_id, to_email, subject, body_text, template, attempts
    from public.email_outbox
    where (
      status = 'queued' and (next_attempt_at is null or next_attempt_at <= now())
    ) or (
      status = 'failed' and next_attempt_at is not null and next_attempt_at <= now()
    )
    order by created_at, email_id
    limit ${limit}
    for update skip locked
  `

  let simulated = 0
  let sent = 0
  let failed = 0

  // shortcut: the row lock is held during sender calls; add a leased processing state before enabling a real email adapter.
  for (const row of rows) {
    const attempts = row.attempts + 1
    if (!options.send) {
      await tx`
        update public.email_outbox
        set status = 'simulated', provider = 'simulated-email', attempts = ${attempts},
            error = null, next_attempt_at = null, sent_at = now()
        where email_id = ${row.email_id}
      `
      simulated++
      continue
    }

    try {
      const delivery = await options.send({
        id: row.email_id,
        toEmail: row.to_email,
        subject: row.subject,
        bodyText: row.body_text,
        template: row.template,
        attempts,
      })
      await tx`
        update public.email_outbox
        set status = 'sent', provider = ${delivery.provider},
            provider_message_id = ${delivery.providerMessageId}, attempts = ${attempts},
            error = null, next_attempt_at = null, sent_at = now()
        where email_id = ${row.email_id}
      `
      sent++
    } catch {
      const exhausted = attempts >= MAX_ATTEMPTS
      if (exhausted) {
        await tx`
          update public.email_outbox
          set status = 'failed', attempts = ${attempts},
              error = 'Email delivery failed.', next_attempt_at = null
          where email_id = ${row.email_id}
        `
      } else {
        const delaySeconds = Math.min(3600, RETRY_BASE_SECONDS * 2 ** (attempts - 1))
        await tx`
          update public.email_outbox
          set status = 'failed', attempts = ${attempts},
              error = 'Email delivery failed.',
              next_attempt_at = now() + (${delaySeconds} * interval '1 second')
          where email_id = ${row.email_id}
        `
      }
      failed++
    }
  }

  return { processed: rows.length, simulated, sent, failed }
}
