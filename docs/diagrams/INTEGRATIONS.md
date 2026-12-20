# Integrations: TikTok Shop, Payment Gateway, Courier

> **Status: PROPOSED / provider-ready design.** No integration credentials or live
> provider adapters exist yet. Integration tables are present in the migrations;
> `20261220000000_integration_readiness.sql` adds retry/token-reference fields and must
> be applied per environment through the normal migration flow. Existing manual staff
> flows remain the fallback until each provider is approved and configured.

## Scope

| Provider | Purpose | Recommended approach |
|---|---|---|
| TikTok Shop Partner API | Import TikTok Shop orders, map SKUs, sync order/return status, receive webhooks | Official TikTok Shop Partner app with OAuth; webhook endpoint + periodic pull sync fallback |
| Payment Gateway API | Checkout session, payment status, refunds | PayMongo or Xendit (Philippines; GCash/Maya/card/bank); confirm availability/onboarding during account setup |
| Courier API | Waybill creation, tracking status | Courier aggregator (e.g. EasyShip/Shippit/iThink) or direct courier (J&T/LBC/Flash/Ninja Van); confirm coverage during account setup |

Exact scopes, endpoints, payload fields, and approval timelines must be checked against the selected providers' current documentation.

## Architecture

- Server-only adapter modules call providers; browser code never sees secret keys.
- Webhook routes verify signature on the raw request body before parsing.
- Every inbound event is recorded in `integration_webhook_events` with a unique `(provider, external_event_id)` for idempotency.
- Provider status changes update `customer_orders`, `payment_transactions`, `shipments`, and `customer_return_requests` through existing domain rules.
- If a provider is disabled/unavailable, staff keep using the current manual entry paths (manual TikTok order, manual payment/refund reference, manual courier/tracking).

## Provider onboarding steps

### TikTok Shop
1. Register seller account and create a TikTok Shop Partner app in the Partner Center.
2. Add required scopes for order read/write, product mapping, fulfillment/return status, and webhooks.
3. Register the OAuth redirect URI and webhook URL.
4. Submit app for review/approval (can take days–weeks).
5. Configure env vars, complete OAuth from `/admin/integrations`, map variants to TikTok SKUs, and enable sync.

### Payment gateway
1. Create merchant account and complete KYC/business verification.
2. Obtain secret key and webhook signing secret from the dashboard.
3. Configure webhook endpoint for payment and refund status events.
4. Test checkout + webhook flow in sandbox/test mode before enabling live keys.

### Courier
1. Create merchant/aggregator account and add pickup/warehouse details.
2. Obtain API key and webhook secret.
3. Register webhook endpoint for shipment/tracking events.
4. Test waybill creation and tracking updates before enabling live bookings.

## Environment variable names (values stay secret)

Configure these as server-side runtime environment variables; never commit values or expose them in client bundles.

| Name | Used by | Purpose |
|---|---|---|
| `TIKTOK_SHOP_APP_KEY` | TikTok adapter | Partner app key |
| `TIKTOK_SHOP_APP_SECRET` | TikTok adapter | Partner app secret |
| `TIKTOK_SHOP_REDIRECT_URI` | TikTok OAuth | Registered OAuth callback URL |
| `TIKTOK_SHOP_WEBHOOK_SECRET` | TikTok webhook | Signature verification |
| `PAYMENT_PROVIDER_SECRET_KEY` | Payment adapter | Server-side API secret key |
| `PAYMENT_WEBHOOK_SECRET` | Payment webhook | Signature verification |
| `COURIER_API_KEY` | Courier adapter | Server-side API key |
| `COURIER_WEBHOOK_SECRET` | Courier webhook | Signature verification |
| `INTERNAL_WORKER_SECRET` | Internal email worker | Bearer auth for the protected outbox endpoint |
| `WEBHOOK_TOLERANCE_SECONDS` | Generic webhook | Optional timestamp skew tolerance, default 300 |

`TIKTOK_SHOP_API_KEY` is retired; use the canonical `TIKTOK_SHOP_APP_KEY` and
`TIKTOK_SHOP_APP_SECRET` names.

Webhook endpoint URLs should also be configurable (for example `TIKTOK_SHOP_WEBHOOK_URL` if required by provider registration).

## Schema status

The integration tables and readiness fields are defined in `supabase/migrations/`, including
`20261220000000_integration_readiness.sql` (`credential_ref`, `token_expires_at`,
`last_error`, `attempts`, `next_attempt_at`, and due-work indexes). Apply migrations in
staging before any approved live rollout; provider adapters remain unimplemented.

| Store | Table | Columns (summary) | Keys / indexes |
|---|---|---|---|
| D10 | `integration_connections` | `connection_id`, `provider`, `external_account_id`, `status`, `scopes`, `credential_ref`, `token_expires_at`, `connected_by`, `created_at`, `updated_at` | PK `connection_id`; FK `connected_by -> users(id)`; unique `(provider, external_account_id)`; server-only |
| D10 | `integration_webhook_events` | `event_id`, `provider`, `external_event_id`, `event_type`, `payload`, `signature_valid`, `status`, `processed_at`, `created_at` | PK `event_id`; unique `(provider, external_event_id)`; index `(provider, status)`; server-only |
| D10 | `channel_product_mappings` | `mapping_id`, `provider`, `variant_id`, `external_product_id`, `external_sku`, `created_at` | PK `mapping_id`; FK `variant_id -> product_variants(variant_id)`; unique `(provider, external_product_id, external_sku)`; server-only |
| D11 | `payment_transactions` | `payment_id`, `order_id`, `provider`, `provider_payment_id`, `amount`, `currency`, `method`, `status`, `checkout_url`, `created_at`, `updated_at` | PK `payment_id`; FK `order_id -> customer_orders(order_id)`; unique `(provider, provider_payment_id)`; index `(order_id)`; server-only |
| D12 | `shipments` | `shipment_id`, `order_id`, `provider`, `external_shipment_id`, `waybill_number`, `courier_name`, `tracking_number`, `status`, `created_at`, `updated_at` | PK `shipment_id`; FK `order_id -> customer_orders(order_id)`; unique `(provider, external_shipment_id)`; index `(order_id)`; server-only |
| D12 | `shipment_events` | `shipment_event_id`, `shipment_id`, `status`, `description`, `occurred_at`, `raw_payload` | PK `shipment_event_id`; FK `shipment_id -> shipments(shipment_id)`; index `(shipment_id, occurred_at)`; server-only |

Storing raw credential material: keep only a server-side secret reference in `credential_ref` (or an encrypted server-side store); do not put provider secrets in public tables or client code.

## Webhook and security requirements

- Verify provider signature over the **raw** body; reject invalid signatures with 4xx before any state change.
- Enforce timestamp/replay tolerance where the provider supports it.
- Insert event first with unique `(provider, external_event_id)`; duplicates return success without reprocessing.
- Never trust amounts/status from the browser; recalculate totals server-side from order/line data.
- Process asynchronously or quickly acknowledge and finish safely; record failures for retry.
- Restrict all integration tables to server-side access (no anon/authenticated direct table grants); staff actions go through authenticated server handlers.
- Manual fallback remains available and must not be blocked when provider env vars are absent.

## Done criteria before marking "live"

- Migration applied to the target database and verified.
- Env vars configured in the deployed environment (not local-only).
- Sandbox test: create order → checkout → payment webhook → order status update.
- Sandbox test: TikTok OAuth + order webhook + SKU mapping.
- Sandbox test: waybill creation + tracking webhook updates.
- Refund test: approved return → gateway refund → return/order status update.
- Signature failure, duplicate webhook, and provider outage tests pass.
