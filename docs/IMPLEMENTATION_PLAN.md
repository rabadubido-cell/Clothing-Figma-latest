# Implementation Plan — Completing the Threadline Webapp

Derived from the updated diagrams in `docs/diagrams/` (ERD + DFD Levels 0–2 + process flow) checked against the current Next.js/Supabase code and the previous ISTR22 proposal.

Sources of truth:
- Live Supabase schema (30 public tables + RLS) and `supabase/migrations/*.sql`
- Current source under `src/` and routes under `src/app/(frontend)/`
- Updated diagrams (integration layer and process `11.0` are **proposed**)

Status legend: **Implemented** = exists and wired; **Partial** = exists with known gap; **Proposed** = design only; **Fix-first** = inconsistency to resolve before/with dependent work.

> **Delivery status (2026-12-19):** The original gap analysis below is retained for history. The approved warehouse, production, procurement-control, ledger-integrity, low-stock velocity, and simulated/manual integration scope is implemented in source and migrations. `integration_connections`, `payment_transactions`, `shipments`, `shipment_events`, `channel_product_mappings`, and `integration_webhook_events` now exist, as do `/admin/warehouses`, `/admin/materials-production`, `/admin/integrations`, and the generic signed webhook route. Real provider APIs, charges, waybill booking, and email delivery remain future work per `docs/REAL_MODE_INTEGRATIONS.md`.

> **Verification evidence:**
> - `pnpm test -- --run`: 14 files, 110 tests passed.
> - `pnpm exec tsc --noEmit` and `pnpm build`: passed; build reports 32 routes using Turbopack. `src/lib/db.ts` also accepts optional `DATABASE_POOL_MAX` (default `10`) so pooler-constrained environments can cap connections.
> - Production runtime on the restored local copy (`threadline_livedata`, with staging Supabase Auth): 30 operations across catalog/warehouse/transfer/sale/return/material/work-order/integration/outbox flows and 17 route checks passed; final stock balances were main `9`, QA warehouse `4`, material `20`, with `0` stock-vs-ledger mismatches. All QA rows and auth users were cleaned up.
> - Staging production runtime: all 30 operations completed; `/admin/warehouses` and `/admin/materials-production` passed before the Supabase staging pooler intermittently reset/timed out HTTP connections during remaining page checks. Staging QA rows and auth user were cleaned up; a complete staging page pass remains blocked by that transient connectivity, while the full runtime flow passed on the restored local database.
> - Production builds and standalone output are verified locally with `pnpm build` and `pnpm start`; deployment uses the repository's pnpm/Node scripts only.
> - **Live schema updated (2026-12-20, approved):** fresh backup `threadline-live-backup-20261220-122121/live-full.dump` (SHA256 `01DE3C261AAD677E9F6EB4268690C2659DA97FA31D74EBC6DF5ADD7BE6352180`). Applied migrations `20261217000000` through `20261219000200` and `supabase/repairs/20261219000100_reverse_duplicate_ledger_rows.sql` (5 correction rows). Verified: required migration columns/tables present, no null `warehouse_id` rows across affected tables, no unrepaired duplicate ledger rows, stock balances match ledger with 0 mismatches, RLS enabled on the new tables, and `getOperationsData` loads all 13 admin sections.
> - **Integration readiness and staging sweep (2026-12-20):** Added `supabase/migrations/20261220000000_integration_readiness.sql` and applied it to staging only (verified 7 new columns, 2 retry indexes, RLS intact). No live schema change was made for this migration. Added canonical provider config/adapter contracts, shared retryable email-outbox worker, protected `POST /api/internal/email-outbox/process`, timestamp-bound generic webhook HMAC verification, and disabled/misleading live-mode UI claims. `pnpm test -- --run`: 17 files, 121 tests passed; `pnpm exec tsc --noEmit` and `pnpm build` passed (new internal route present, standalone prepared with no bundled env files). Staging authenticated sweep passed 29 checks: 13 public routes, all 13 admin sections as an administrator, manager dashboard and `/admin/users` denial, and unconfigured worker `503`; temporary QA staff/auth accounts were deleted and cleanup verified at 0 staff rows. Real provider API calls remain unimplemented and disabled.

## Core module grouping (official)

The paper uses **three core modules**; the other capabilities are supporting modules. This grouping does not change the ERD or DFD; it only groups the existing DFD processes for documentation.

| Core module | Scope | Routes / DFD processes / stores |
|---|---|---|
| **1. Inventory & Catalog Management** | Products, categories, variants, sizes/colors, photos; stock balances, movement ledger, adjustments, stock-in, QR/scan; reorder data | `/admin/products`, `/admin/inventory`, `/admin/scan`; DFD `6.0`, `8.0`; D2, D3 |
| **2. Procurement & Supplier Management** | Suppliers and supplied variants/costs; purchase-order drafting, approval, ordering, receiving; suggested buys/planning | `/admin/suppliers`, `/admin/purchase-orders`, `/admin/planning`; DFD `7.0`; D2, D3, D5 |
| **3. Sales, Orders & Returns Management** | Storefront checkout/orders, direct sales, fulfillment/status, TikTok order entry, returns/refunds | `/e-com`, `/e-com/checkout`, `/admin/sales-returns`; DFD `2.0`, `3.0`, `4.0`, `5.0`; D3, D4, D6, D7, D8, D9 |

**Supporting modules:** User & Access (`1.0`, `10.0`), Reports & Dashboard (`9.0`), and Integrations (`11.0`, proposed; extends module 3 once built).

Paper wording: “The system has three core modules — Inventory & Catalog, Procurement & Supplier, and Sales, Orders & Returns — supported by User & Access, Reporting & Dashboard, and Integrations.”

## 1. Priority summary

| Priority | Work | Why |
|---|---|---|
| P0 | Apply proposed integration schema (`D10`–`D12`, 6 tables) + env/config + webhook plumbing | Unblocks process `11.0`; currently only manual entries exist |
| P0 | Fix `Production Staff` role mismatch in `users.role` CHECK | Role exists in code/UI; DB rejects it |
| P0 | Align purchase-order and sales status vocabularies (domain vs handler/DB) | Prevents validation/update failures and doc drift |
| P0 | Implement adapters and webhook routes for payment, TikTok, courier, refunds | Core missing capability in updated DFD |
| P1 | Decide scope of unbacked admin sections (`warehouses`, `materials-production`) | Either build tables/processes or remove/disable from navigation |
| P1 | End-to-end integration behavior in existing checkout/fulfillment/returns with manual fallback | Ensures current flows keep working while providers are onboarding |
| P2 | Update old proposal/paper to match actual stack, roles, modules, scope, diagrams | Old paper describes Express/Prisma and excludes current features |
| P2 | Legacy column cleanup (`products.image_url`, text size/color columns) | Optional tidy-up; keep if backward compatibility needed |

## 2. DFD/ERD traceability and tasks

| Process / store | Current state | Implementation tasks |
|---|---|---|
| 1.0 Auth & Account (`auth.users`, `users`, `customer_profiles`, `customer_addresses`) | Implemented | Verify all routes use shared sign-in/session helpers. Fix `users.role` CHECK to include `Production Staff` (or remove Production role from code/UI if out of scope). |
| 2.0 Storefront Catalog & Wishlist (`products`, `product_variants`, sizes/colors, images, wishlist) | Implemented | Keep normalized size/color and `product_images` as source of truth; confirm storefront does not rely on legacy `products.image_url` or text size/color. |
| 3.0 Checkout & Orders (`customer_orders`, items, events, shipping zones) | Implemented, **Partial** for payments | Existing manual payment choice stays. Add P3 → 11.0 flow: on online payment method, call P11.3 to create checkout session; show redirect/status; keep COD/manual path. Ensure order totals are recomputed server-side; never trust client amount. |
| 4.0 Fulfillment & Returns (`customer_orders`, returns, notifications) | Implemented (manual) | Keep manual TikTok order entry, manual courier/tracking, manual refund fallback. Add optional P4 → 11.0 calls: P11.2 can create TikTok orders/status; P11.5 create waybill + consume tracking webhooks; P11.4 refund via gateway. Enforce signature/idempotency for webhook-originated updates. |
| 5.0 Direct Sales (`sales`, `sale_items`, inventory ledger) | Implemented | Align `sales.status` domain rule (`partially-returned`) with DB CHECK (`Completed/Cancelled/Returned`) — either add status to DB/handler or remove from domain rule. Add/confirm tests for sale, cancel, return. |
| 6.0 Inventory (`inventory`, `inventory_transactions`) | Implemented | No integration-specific changes expected; ensure any Shopify/TikTok stock sync (if later added) goes through ledger movements, not direct stock updates. Decide `warehouses` section: implement tables/transfer process or remove from sidebar/role map. |
| 7.0 Procurement & Suppliers (`suppliers`, `supplier_products`, POs, receipts) | Implemented, **Partial** | Align PO domain statuses (`rejected`, `sent`) with handler/DB statuses (`Draft → Pending Approval → Approved → Ordered → Partially Received → Received`). Decide `materials-production` section: build backing tables/process or remove from UI. Keep supplier payments out of scope unless requested. |
| 8.0 Catalog Management (`categories`, `products`, variants, sizes/colors, `product_images`) | Implemented | Add channel mapping management UI/action for proposed `channel_product_mappings` (for P11.2 TikTok SKU mapping), or map within `/admin/integrations` flow. |
| 9.0 Reporting & Notifications (`D2`–`D9`) | Implemented | If integration tables are added, consider whether reports should include online payments/shipments; minimum: no regressions to existing reports/notifications. |
| 10.0 Staff Administration (`users`) | Implemented | Apply role CHECK fix; make sure admin user creation and role UI accept the same role list as the DB. |
| 11.0 Integrations & Payment/Shipment Sync (`D10`–`D12`) | **Proposed** | See section 3. |
| D10 Integration Connections & Webhook Events | **Proposed** | `integration_connections`, `integration_webhook_events`; server-only access; OAuth token/credential reference; event idempotency. |
| D11 Payment Transactions | **Proposed** | `payment_transactions`; provider payment/refund records linked to `customer_orders`. |
| D12 Shipments & Tracking | **Proposed** | `shipments`, `shipment_events`; waybill/tracking linked to `customer_orders`. |

## 3. Process 11.0 implementation backlog (Proposed → build)

### 11.1 TikTok OAuth & connection management
- Add `/admin/integrations` real UI (currently sidebar-only/empty) for provider connection status, connect/disconnect actions, and SKU mapping.
- Implement TikTok OAuth authorization URL + callback route, state validation, token exchange/refresh, and secure server-side storage of credentials.
- Persist connection state in `integration_connections` (status, scopes, `credential_ref`, expiry, connected_by).
- Restrict actions to authorized staff roles (Administrator/Manager as decided) and log changes.

### 11.2 TikTok order/product sync & webhook intake
- Add signed webhook route for TikTok events.
- Add pull sync fallback for orders/products if webhooks missed.
- Map external products/SKUs through `channel_product_mappings` to `product_variants`.
- Create/import TikTok orders into `customer_orders`/`customer_order_items`/`customer_order_events` with channel indicator, idempotent on external order id.
- Push/reflect status updates and return events between app and TikTok.
- Notify staff via `operations_notifications`.

### 11.3 Payment checkout session & webhook
- Add server-side payment adapter with env config (`PAYMENT_PROVIDER_SECRET_KEY`, `PAYMENT_WEBHOOK_SECRET`).
- During checkout (P3), for online payment methods create checkout session and persist `payment_transactions` row (`pending`).
- Add payment webhook route: verify signature, record raw event, update `payment_transactions` and `customer_orders.payment_status` via domain rules.
- Ensure checkout success/failure/cancel flows are visible to customer and idempotent on retries.
- Keep existing manual/COD flow working when env vars are absent.

### 11.4 Refund request & status sync
- On approved/inspected return (P4.8), if payment was gateway-collected, request refund via adapter and store status/reference in `payment_transactions` + `customer_return_requests`/`customer_orders`.
- Handle refund webhooks and manual fallback reference entry.
- Enforce refund amount ≤ approved return value and original paid amount.

### 11.5 Waybill creation & tracking webhook
- Add courier adapter (`COURIER_API_KEY`, `COURIER_WEBHOOK_SECRET`) and server action/route to request waybill on accepted/preparing order.
- Persist `shipments` row and `shipment_events`; update order tracking fields/status based on webhook events.
- Provide manual tracking entry fallback.
- Verify provider payloads carefully; never let a webhook skip required order transition rules (or document allowed sync transitions).

### 11.6 Webhook verification, idempotency & event log
- Shared helper for raw body signature verification, replay tolerance, unique `(provider, external_event_id)` insert, status/retry recording in `integration_webhook_events`.
- Return 2xx on duplicates; log failed signatures without state changes.
- Add tests for invalid signature, duplicate event, out-of-order event, provider failure/retry.

## 4. Schema and data-integrity work

1. Add migration for six proposed tables with PK/FK/unique indexes listed in `docs/diagrams/INTEGRATIONS.md`.
2. Add RLS/access policy: these tables are server-only (no anon/authenticated direct access); staff access goes through app server handlers. Follow the same pattern as existing service-connection operations.
3. Fix `users.role` CHECK to include `Production Staff` (verify live constraint name from migrations before altering; migration is destructive-adjacent — confirm with user before applying).
4. Decide and apply PO/sales status alignment:
   - PO: either keep `Draft/Pending Approval/Approved/Ordered/Partially Received/Received` and update domain docs/rules, or add `rejected`/`sent` consistently.
   - Sales: either add `partially-returned` to DB CHECK/handler or remove from domain rule.
5. `warehouses` and `materials-production`: choose **implement** (new tables + DFD processes) or **remove** from sidebar/role map; do not leave unbacked sections in the completed system.

## 5. Cross-cutting requirements

- Validation at trust boundaries (server allowlists, never trust client totals/status).
- Accessibility and responsive UI for new `/admin/integrations` screens and checkout payment status.
- Secrets only in server env; never in client bundles or Payload/public tables. Do not commit values.
- Structured errors returned to UI for integration failures; preserve manual fallback.
- Logging/observability for webhook failures and provider API errors without leaking secrets.

## 6. Paper / proposal alignment checklist (previous ISTR22 paper)

The prior paper is reference only; update these sections if the paper must match the actual plan:

| Paper section | Update needed |
|---|---|
| Proposed System Architecture | Replace React + Express + Prisma + Supabase with **Next.js App Router + Supabase Auth/Postgres/Storage** (server actions/handlers, `postgres` client, Supabase Storage bucket). |
| Target Users / Roles | Add **Production Staff** (and confirm role list matches DB after CHECK fix). Mention customer as storefront user/account holder. |
| Proposed System Modules / Features | Replace the old seven-module list with the three core modules: **Inventory & Catalog Management**, **Procurement & Supplier Management**, **Sales, Orders & Returns Management**. Keep User & Access, Reports & Dashboard, and Integrations as supporting modules. Add storefront/customer accounts, checkout, shipping zones, product photos, size/color chart, wishlist, notifications, returns, and proposed TikTok/payment/courier integrations under the relevant core module. |
| Data Requirements / Entities | Replace preliminary entity list with the actual 30 live tables + proposed 6 integration tables; update relationships (orders, returns, shipping zones, normalized sizes/colors/images, supplier products, PO receipts). |
| Proposed System Processes | Update to DFD processes `1.0`–`11.0` including current returns/fulfillment and proposed integration process. |
| Scope and Limitations | Remove outdated exclusions (customer accounts, order fulfillment, courier tracking, external marketplace); state that TikTok/payment/courier integrations are planned/provider-ready with manual fallback until provider approval, and forecasting remains simple rules/tables. |
| System Diagrams list | Match the new diagrams (ERD, context/DFD0, DFD1, DFD2, process flow); fix figure numbering/captions (old paper has mismatched Figure 3/4 references). |
| Development Plan | Map phases to actual remaining work (schema fixes, integration adapters/webhooks, tests, docs). |

## 7. Suggested execution order and verification

1. **M0 — schema fixes:** role CHECK, PO/sales status decisions, unbacked-section scope decision; migration for integration tables.
2. **M1 — integration foundation:** env/config validation, provider adapter interface, webhook verification/idempotency/event log (11.6), `/admin/integrations` foundation.
3. **M2 — payment:** 11.3 checkout + webhook + refund 11.4, including manual fallback tests.
4. **M3 — TikTok:** 11.1 OAuth/connection + 11.2 order/product sync/webhooks + SKU mapping.
5. **M4 — courier:** 11.5 waybill + tracking webhook + manual fallback.
6. **M5 — paper/docs sync and regression pass.**

Verification per milestone:
- `pnpm test`
- `pnpm exec tsc --noEmit`
- `pnpm build`
- Manual/route checks for `/e-com/checkout`, `/admin/sales-returns`, `/admin/integrations`, webhook endpoints; webhook tests with invalid signature, duplicate, and out-of-order payloads.
- Migration check on a non-production/staging DB first; confirm RLS/no client exposure and live schema table count before claiming "live".

## 8. Explicitly out of scope unless requested

- Supplier payments / accounting.
- Advanced AI forecasting (current simple movement/reorder rules remain).
- Multi-warehouse support (unless `warehouses` section is chosen to be implemented).
- Replacing existing manual fallback flows.
