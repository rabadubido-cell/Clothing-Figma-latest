## Surface
Public storefront at `/` and `/shop`, with customer account, checkout, and order-history routes. Mode: Persuade. Audience: customers shopping the existing apparel catalog. Job: browse a real style, select an available size and color, add it to a bag, and complete an authenticated checkout.

## Direction contract
THESIS: A size-run rail keeps one real style in focus while making its valid size and color choices immediate; it refuses a generic hero followed by a uniform card grid.
OWN-WORLD: Carry Emission Rail into warm paper, white product surfaces, graphite ink, and restrained teal for action and availability. Keep full quiet borders, compact labels, and the existing 8px control / 12px card language. Never invent product photography.
STORY: A shopper sees the actual catalog, chooses a style and available variant, then checks out with a saved or new address. Signature interaction: changing color or size updates the selected SKU and availability before Add to bag can act.
FIRST VIEWPORT: At desktop, a concise shop header and catalog heading lead into a narrow style index, one active product/photo field, and a right buy rail with price, color, size, availability, and Add to bag all visible. On mobile, stack the same information in that order. Motion is one brief teal rail response to a valid selection; respect reduced motion.
FORM: Size-run rail, the assigned structure at position 4; seed: 4b349f4846d570b5.
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Audience and constraints
The storefront uses existing catalog prices as final, tax-inclusive PHP prices. Customer sign-up requires verified email and remains separate from staff auth. Shipping fees are manually configured by zone; an unmatched address cannot check out. Payment is COD or manually verified GCash, Maya, or MariBank transfer. No TikTok API/webhook, payment gateway, carrier integration, status email, or customer-initiated return. Staff-entered courier details and order status appear in customer accounts. Optional product photos are uploaded by authorized staff.

## Unresolved decisions
None for the confirmed scope. Do not invent shipping rates; checkout stays blocked until a staff member configures a matching zone rate.
