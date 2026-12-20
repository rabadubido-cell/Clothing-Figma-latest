# Real-Mode Integrations Readiness Note

Status: current app behavior is **simulated/manual mode**. Provider-agnostic readiness
groundwork is in place, but no live provider adapter is enabled. This note lists what must
change before real provider APIs, payments, shipments, and email delivery are enabled.

## Current simulated behavior

- **Connections:** Staff manage provider status in simulated mode. Live mode is rejected
  even when credentials are present because provider adapters are not implemented yet.
- **Payments:** Checkout creates the order and records a `payment_transactions` row with
  provider `simulated-payment`. No checkout session, charge, redirect, or refund occurs.
- **Courier:** Handoff stores shipment data manually from staff input. No waybill API is
  called.
- **Email:** Order status changes queue `email_outbox` rows transactionally. The shared
  worker claims due rows and marks them `simulated` by default; no email is sent.
- **TikTok Shop:** Orders are entered manually. There is no OAuth, product sync, or
  provider order webhook sync.
- **Webhooks:** The generic route verifies a timestamp-bound HMAC signature over the raw
  body, enforces a timestamp tolerance, logs attempts, and deduplicates by
  `(provider, external_event_id)` before updating payment/shipment rows. Provider-specific
  signature formats and headers are not implemented.

## Readiness groundwork

- Adapter contracts live in `src/backend/integrations/types.ts`; canonical provider config
  validation lives in `src/backend/integrations/config.ts`.
- `supabase/migrations/20261220000000_integration_readiness.sql` adds non-secret
  `credential_ref`, `token_expires_at`, and `last_error` fields, retry metadata
  (`attempts`, `next_attempt_at`), and due-work indexes. Apply it through the normal
  environment migration flow; live application still requires explicit approval.
- `src/backend/integrations/email-outbox.ts` claims due rows with `FOR UPDATE SKIP LOCKED`,
  preserves simulated mode as the default, and defines bounded retry/backoff for a future
  sender adapter.
- `POST /api/internal/email-outbox/process` runs the shared batch worker when authorized by
  `INTERNAL_WORKER_SECRET`; it returns `503` when the secret is not configured and `401`
  for invalid credentials.
- Generic webhooks require `x-threadline-timestamp` (or `x-webhook-timestamp`) and sign
  `${timestamp}.${rawBody}` with `x-threadline-signature` (or `x-webhook-signature`).
  `WEBHOOK_TOLERANCE_SECONDS` defaults to `300` and is capped at `3600`.
- The staff `process-email-outbox` action reuses the same shared worker.

## Accounts and credentials needed

Choose providers and obtain:

- **Payment:** PayMongo or Xendit merchant account (GCash/Maya/card/bank), KYC approval,
  secret key, and webhook signing secret.
- **Courier:** J&T/LBC/Flash/Ninja Van or an aggregator. API key, webhook secret, and
  pickup/warehouse details.
- **Email:** SMTP provider or transactional email service such as Resend. API key and
  verified sender domain/from address.
- **TikTok Shop:** Seller account, Partner app, approved scopes, OAuth redirect URI, and
  webhook URL.

Register public HTTPS callback and webhook URLs with each provider.

## Environment variables

Canonical provider and worker names:

- `PAYMENT_PROVIDER_SECRET_KEY`
- `PAYMENT_WEBHOOK_SECRET`
- `COURIER_API_KEY`
- `COURIER_WEBHOOK_SECRET`
- `TIKTOK_SHOP_APP_KEY`
- `TIKTOK_SHOP_APP_SECRET`
- `TIKTOK_SHOP_REDIRECT_URI`
- `TIKTOK_SHOP_WEBHOOK_SECRET`
- `INTERNAL_WORKER_SECRET`
- `WEBHOOK_TOLERANCE_SECONDS` (optional, default `300`)

`TIKTOK_SHOP_API_KEY` is retired; use `TIKTOK_SHOP_APP_KEY` and
`TIKTOK_SHOP_APP_SECRET`. Detection of configured variables never enables live mode by
itself while adapters are unavailable.

Needed additions or alignment:

- Add email provider credentials, verified `EMAIL_FROM`, batch size, and worker timeout
  before implementing a real sender adapter.
- Add provider sandbox/live base URL configuration or an explicit provider mode flag
  when adapters are implemented.

Secrets stay in server runtime env or an encrypted server-side secret store. Never expose them
in client bundles, public tables, logs, or the repository.

## Schema additions likely needed

- `integration_connections`: `credential_ref`, `token_expires_at`, and `last_error` are
  added by the readiness migration; still needed are any provider-specific refresh/scope
  metadata and the encrypted secret store implementation.
- `payment_transactions`: provider session/callback correlation, refund linkage, failure
  reason, and paid/refunded timestamps.
- `shipments`: provider booking status/error and label/document URL if supported.
- `integration_webhook_events`: `attempts` and `next_attempt_at` are added by the
  readiness migration; a retry processor is still needed.
- `email_outbox`: `attempts` and `next_attempt_at` are added by the readiness migration;
  `provider_message_id` already exists.

## Code changes by integration

- **Server-only adapter layer:** Add provider modules under `src/backend/integrations/`.
  Browser code must never call provider APIs or receive secret keys.
- **Payment:**
  - Checkout creates a real provider checkout session and stores `checkout_url` and a
    pending transaction.
  - Redirect the customer to the provider and add a return/result route.
  - Replace generic paid handling with provider webhook verification: signature,
    timestamp/replay tolerance, amount and currency matching against the order, and
    idempotency.
  - Implement refund requests tied to approved returns and the original payment.
  - Keep manual/COD and simulated test mode behind explicit configuration.
- **Courier:**
  - Create waybills on accepted/handoff actions using the provider API.
  - Store provider shipment ID, waybill, tracking number, and status.
  - Verify provider tracking webhooks, append `shipment_events`, and enforce allowed order
    transitions.
  - Support cancellation, booking failure, and manual tracking fallback.
- **Email:**
  - The shared batch worker claims rows with row locking and batch limits; the protected
    internal endpoint and staff action both use it.
  - Implement a real sender adapter that sends via the provider, stores provider message
    ID/status/error, and retries transient failures without duplicate sends.
  - Schedule the protected worker through a job runner or cron when live delivery is
    implemented, and replace the transaction-held row lock with a leased processing state
    before calling an external sender.
- **TikTok Shop:**
  - Add OAuth connect/callback with state validation, token exchange, encrypted storage,
    and refresh handling.
  - Sync products/SKUs through `channel_product_mappings`.
  - Implement provider order/product/return webhooks with deduplication and order import.
  - Add periodic pull sync as fallback for missed webhooks.
  - Push status and return updates back to TikTok.

## Webhook changes

The generic route now binds `x-threadline-signature` (or `x-webhook-signature`) to
`x-threadline-timestamp` (or `x-webhook-timestamp`) and rejects stale timestamps using
`WEBHOOK_TOLERANCE_SECONDS`. These generic HMAC headers are still for simulation and
groundwork; real mode requires:

- Provider-specific signature headers and algorithms over the raw request body.
- Timestamp tolerance and replay protection exactly as each provider specifies (the
  generic tolerance should not replace provider-specific algorithms).
- Provider-specific event schemas and status mappings.
- Duplicate events return 2xx without reprocessing.
- Safe failure logging and retry handling without leaking secrets.
- Separate endpoints or routing when provider formats conflict.

## UI changes

- Replace manual connected/live toggles with OAuth connect/reconnect/disconnect and
  health/test status for TikTok.
- Disable live mode unless credentials and provider settings are configured.
- Show checkout redirect, success, failure, and retry states.
- Add waybill/cancel booking actions and a tracking timeline for couriers.
- Show email provider message ID, retry count, last error, and resend/retry actions.
- Label simulated mode clearly to staff/customers and prevent accidental live charges
  while in simulated mode.

## Security and operations requirements

- Keep integration tables server-only under RLS; all staff access goes through
  authenticated server handlers.
- Recalculate order totals server-side and verify webhook amounts against stored orders.
- Use rate limiting, safe error messages, retry/backoff, audit logging, and alerting for
  webhook/API failures.
- Test in provider sandboxes before enabling live keys.
- Keep manual fallback flows usable when a provider is down or unconfigured.

## Real-mode acceptance checklist

- Provider accounts approved and sandbox/production credentials configured.
- Public HTTPS webhook and OAuth callback URLs registered.
- Migration applied to staging, then live only after backup and restored-copy dry-run.
- Sandbox end-to-end passes for:
  - checkout -> payment webhook -> order paid;
  - approved return -> refund -> refunded state;
  - TikTok OAuth -> SKU mapping -> order webhook/pull sync;
  - courier waybill -> tracking webhook -> delivered;
  - email sent once with a provider message ID.
- Invalid signature, duplicate event, provider outage, retry, and manual fallback tests
  pass.
- Live keys enabled only after sandbox verification.
