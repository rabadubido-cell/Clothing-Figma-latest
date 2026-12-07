# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Customers shopping the Threadline apparel catalog, plus internal staff managing product styles and size/color variants, inventory, purchasing, sales, and returns. Staff roles include administrator, inventory, sales, procurement, manager, and production.

## Product Purpose

Connect a customer-facing apparel storefront with the staff workflows that maintain products, stock, purchasing, orders, and returns.

## Positioning

Threadline is a practical clothing shop backed by a focused apparel operations workspace. Customers browse and order through the public storefront; staff process orders and maintain the catalog and inventory separately.

## Operating Context

Customers use the public storefront, verify an email account, check out with a saved or new Philippine shipping address, and view order status and manually entered courier details. Staff work from `/dashboard` and `/login`, use role-limited access, and record operational changes.

## Capabilities and Constraints

- The public storefront uses the existing product and variant catalog; catalog prices are final and tax-inclusive, displayed in PHP. Product photos are optional and staff-managed.
- Checkout requires a verified customer account. Shipping is configured by staff-managed zone rates; checkout is blocked when an address has no configured rate.
- Website and manually entered TikTok Shop orders use a review, fulfillment, delivery, and return workflow. There is no live TikTok integration or webhook.
- Payment is Cash on Delivery or a manually verified GCash, Maya, or MariBank transfer. There is no payment gateway; staff contact customers outside the app with transfer instructions and record verification/refunds in the operations workspace.
- Customers can see order status and staff-entered courier/tracking details in their account. There is no live carrier integration, transactional status email, or customer-initiated in-app return.
- Return eligibility lasts 168 hours from recorded delivery. Sales approves/declines and records refunds; Inventory receives and inspects items. Only resalable units return to stock. Pre-handoff cancellation releases reservations; physical stock is deducted at courier handoff.
- Walk-in and wholesale sales remain immediate completed sales. Product edits must not bypass audited stock history.

## Brand Commitments

The existing product is Threadline, serving an online clothing business. The operations workspace retains the Emission Rail design system; the storefront uses the same palette and component language without introducing a second brand.

## Evidence on Hand

The current application contains apparel catalog and operations screens with example product, inventory, sales, and purchase-order records. No verified customer claims, testimonials, or performance benchmarks have been provided.

## Product Principles

- Keep product styles and size/color choices clear for shoppers and staff.
- Preserve auditable stock history when catalog workflows change.
- Respect staff roles across operational workflows.
- Keep customer accounts separate from staff accounts.
- Treat reservations, order transitions, return windows, and restocking as server-enforced business rules.
