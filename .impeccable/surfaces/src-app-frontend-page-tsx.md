---
version: 1
slug: "src-app-frontend-page-tsx"
primary_target: "src/app/(frontend)/page.tsx"
related_targets: ["src/app/(frontend)/shop/page.tsx"]
---

## Surface
Public customer home at `/`, with `/shop` as the catalog and `/shop#about` as its About section. Customers discover real apparel styles, filter by available audience/category/color, select a real size and color, add to a browser-local bag, and check out only after email verification. Catalog content is a build-time snapshot; staff catalog changes appear after the next site Publish. Mode: Persuade.

## Direction contract
THESIS: Start with the actual category index and a real product preview, rejecting an empty hero and an undifferentiated grid.
OWN-WORLD: Extend Threadline's Emission Rail into warm paper, graphite ink, full quiet borders, and restrained teal for active choices and actions; retain the established typography and component language.
STORY: Customers see the shop's real categories, open a style, choose an available variant, and reach the existing checkout.
FIRST VIEWPORT: Compact Threadline navigation; a large catalog-led heading and Shop all styles action; a responsive index of existing categories; then a real product preview with name, price, photo or honest missing-photo state. Keep audience filters hidden until products are classified.
FORM: The Category Index; position 1 on the dealt list; seed:4deb0edd1f661087.
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Audience and constraints
The home and catalog use existing product/category/variant data and catalog photos only. Do not copy other brands' layouts, assets, product data, or claims. Add no unverified brand story, shipping, sustainability, or garment claims. Existing checkout, shipping rates, and payment rules remain unchanged. Theme starts light and remembers a manual choice; dark mode remains available. Customer access requires verified email.

The selected `category-index.html` sketch is composition and palette guidance only. Do not reuse its sample product name, photo, description, SKU, price, stock, or copy; render the corresponding live catalog records instead.

## Unresolved decisions
None. Keep products without an assigned audience in the general catalog; never infer or bulk-assign audience.
