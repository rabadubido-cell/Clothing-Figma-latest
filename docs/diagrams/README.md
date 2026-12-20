# Threadline System Diagrams

Generated from the **live Supabase schema**, the migration SQL in `supabase/migrations/`, and the current Next.js source. Status notes below were reconciled with the applied migrations and current handlers; re-export the diagrams if you need them to reflect the expanded schema visually.

## Files

| File | Diagram |
|---|---|
| `01-erd.mmd` / `01-erd.drawio` | Final Entity Relationship Diagram (Crow's-foot) |
| `02-system-context.mmd` / `.drawio` | System Context Diagram (DFD Level 0) |
| `03-dfd-level-1.mmd` / `.drawio` | DFD Level 1 |
| `04-dfd-level-2.mmd` / `.drawio` | DFD Level 2 (one draw.io page per Level 1 process) |
| `05-process-flow.mmd` / `.drawio` | High-level Process Flowchart (swimlanes) |
| `INTEGRATIONS.md` | Provider onboarding, env var names, proposed integration DDL |
| `../IMPLEMENTATION_PLAN.md` | Gap analysis and implementation backlog derived from these diagrams |

> **Integration layer status:** The six integration tables (`D10`–`D12`) exist through `supabase/migrations/20261217000000_warehouse_production_integrations.sql` and were applied to live through the approved migration batch. `20261220000000_integration_readiness.sql` adds retry/token-reference fields and is verified/applied in staging only; live application requires separate approval. Provider adapters and live external API calls remain unimplemented; simulated/manual staff flows remain the fallback.

## Data stores (DFD) <-> ERD tables

| Store | Tables |
|---|---|
| D1 Staff & Auth Identity | `users`, `auth.users` |
| D2 Catalog & Images | `categories`, `products`, `product_variants`, `product_images`, `sizes`, `colors`, `product_sizes`, `product_size_equivalents` |
| D3 Inventory & Stock Ledger | `inventory`, `inventory_transactions` |
| D4 Direct Sales | `sales`, `sale_items` |
| D5 Procurement | `suppliers`, `supplier_products`, `purchase_orders`, `purchase_order_items`, `po_receipts` |
| D6 Customers & Shipping | `customer_profiles`, `customer_addresses`, `customer_wishlists`, `shipping_zones`, `shipping_zone_provinces` |
| D7 Customer Orders | `customer_orders`, `customer_order_items`, `customer_order_events` |
| D8 Returns | `customer_return_requests`, `customer_return_items` |
| D9 Notifications | `operations_notifications`, `operations_notification_reads` |
| D10 Integration Connections & Webhook Events | `integration_connections`, `integration_webhook_events` |
| D11 Payment Transactions | `payment_transactions` |
| D12 Shipments & Tracking | `shipments`, `shipment_events` |
| External storage | Supabase Storage bucket `product-images` (referenced by `product_images.storage_path`) |

`auth.users` and `product-images` are Supabase-managed; they are not in `public`. FK and CHECK details are taken from the migrations because the live schema dump lists only PK/unique/nullability.

## Process -> routes / handlers -> stores

| Process | Routes / handlers | Stores |
|---|---|---|
| 1.0 Auth & Account | `/login`, `/forgot-password`, `/reset-password`, `/api/auth/login|forgot-password|reset-password|callback`, `/api/customer/signup|resend-verification|profile|profile/complete|auth/callback|logout`, `/api/app/logout`, `src/backend/auth/resolve-sign-in.ts`, `src/backend/auth/session.ts` | D1, D6 |
| 2.0 Catalog & Wishlist | `/e-com`, `/e-com/shop`, `/e-com/account/wishlist`, `/api/customer/wishlist`, `src/backend/storefront/data.ts` | D2, D3, D6 |
| 3.0 Checkout & Orders | `/e-com/checkout`, `POST /api/customer/orders`, `/api/customer/addresses`, `src/domain/commerce/rules.ts`, `philippines-geography.ts` | D3, D6, D7, D9 |
| 4.0 Fulfillment & Returns | `/admin/sales-returns`, `src/backend/operations/handle-operation.ts` actions `customer-order-transition`, `customer-tiktok-order-create`, `customer-return-create|decision|inspection|refund` | D3, D6, D7, D8, D9 |
| 5.0 Direct Sales | `/admin/sales-returns`, actions `record-sale`, `cancel-sale`, `return-sale-item(s)` | D3, D4 |
| 6.0 Inventory | `/admin/inventory`, `/admin/scan`, actions `adjust-stock`, `stock-in`, `qr-stock-in`, `src/domain/inventory/rules.ts` | D2, D3 |
| 7.0 Procurement | `/admin/suppliers`, `/admin/purchase-orders`, `/admin/planning`, supplier/PO actions | D2, D3, D5, D9 |
| 8.0 Catalog Management | `/admin/products`, product/category/variant/size/color actions, `POST /api/app/variant-images` | D2, Supabase Storage bucket |
| 9.0 Reporting & Notifications | `/admin/dashboard`, `/admin/reports`, action `mark-notification-read`, `src/domain/commerce/sales-analytics.ts` | D2-D9 |
| 10.0 Staff Administration | `/admin/users`, user actions, `src/backend/access/staff.ts` | D1 |
| 11.0 Integrations & Payment/Shipment Sync (simulated/manual) | `/admin/integrations`, `POST /api/integrations/webhooks/[provider]`, `POST /api/internal/email-outbox/process`, integration/outbox actions in `src/backend/operations/handle-operation.ts`, `src/backend/integrations/` | D2, D7, D8, D10, D11, D12 |

## Order / return / purchase-order lifecycle in code

- Customer order statuses: `pending_review -> accepted -> preparing -> in_transit -> delivered`; branches `rejected` (from pending_review) and `cancelled` (from pending_review/accepted/preparing). Handoff performs the `SALE` stock movement; cancellation/rejection sets `refund_due` when already paid.
- Return statuses: `pending_review -> approved -> partially_received -> awaiting_refund -> refunded`; `declined` branch. Return eligibility: `delivered_at` within 168 hours. Only resalable received units create a `RETURN` stock movement.
- Purchase orders (handler/DB): `Draft -> Pending Approval -> Approved -> Ordered -> Partially Received -> Received`; reject returns Pending Approval to Draft. Receipt creates a `RECEIPT` stock movement.
- Direct sales: record creates `Completed` + `SALE`; cancel restores stock via `CANCELLATION`; return restores stock via `RETURN` with `SALE_ITEM:<id>` remarks.
- RLS: owner-scoped SELECT for customer profiles/addresses/orders/order items/events/returns; public SELECT for `product_images`, `sizes`, `colors`, `product_sizes`, `product_size_equivalents`; wishlist own SELECT/INSERT/DELETE. Staff mutations run through the server app using the service DB connection.

## Discrepancy notes (code vs database)

1. **Role and status vocabularies:** The applied warehouse/production/integration migrations align the `users.role`, purchase-order status, and sales status CHECK constraints with the current handlers. Re-check any environment that has not applied those migrations.
2. **Backed admin sections:** `materials-production`, `warehouses`, and `integrations` now have backing tables/data queries; see `docs/IMPLEMENTATION_PLAN.md` for applied migration and verification evidence. Schema push to live and staging is tracked there.
3. **Legacy columns:** `products.image_url` and text `product_variants.size/color` are retained alongside the normalized `product_images`, `sizes`, `colors`, `product_size_id`, `color_id`; legacy `product_variant_images` was folded into `product_images` and dropped.
4. **Route naming:** `PRODUCT.md` refers to `/dashboard`; actual staff routes are `/admin/[section]` with `/[section]` legacy redirects. Storefront is `/e-com/` with legacy `/shop`, `/checkout`, `/account` redirects.
5. **Integrations remain simulated/manual:** Payment, courier/tracking, TikTok Shop, and email adapters do not call real providers. Generic signed webhooks, readiness config, the shared outbox worker, and the protected internal worker endpoint are implemented groundwork; provider-specific adapters and approvals remain future work.
6. **Legacy paper docs are stale:** the ISTR22 proposal describes React + Express + Prisma; the actual app is Next.js App Router + Supabase (Auth, Postgres via `postgres`, Storage). See `../IMPLEMENTATION_PLAN.md` for the paper-update checklist.

## Verification performed

- All `.drawio` files parsed as XML.
- Mermaid sources checked for balanced blocks and valid entity/relationship identifiers.
- Every FK/CHECK note cross-checked against `Db.md` and `supabase/migrations/*.sql`.
- Integration notes reconciled 2026-12-20 with the applied migration set, staging readiness migration verification, and current handlers/tests; live application of `20261220000000_integration_readiness.sql` remains pending explicit approval.
