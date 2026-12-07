---
version: 1
slug: "d-components-operations-operationsapp-tsx-c298b639"
primary_target: "src/app/(frontend)/_components/operations/OperationsApp.tsx"
related_targets: ["src/app/(frontend)/_components/operations/products/ProductCatalogPanel.tsx"]
---

# Products surface

## Scope and visitor mode

Redesign `/products` in Operate mode. Staff need to find a style, inspect its size/color variants and stock, edit catalog metadata, and safely remove eligible products.

## Task, proof, and constraints

Show the real catalog and its current operational state. Search must include style names, style codes, variant SKUs, colors, and sizes. Keep familiar navigation and standard controls. Preserve role access, product/variant relationships, and audited inventory workflows; catalog edits must never change stock. Products with variants remain non-deletable. Keep detail/edit in a side drawer, with a separate delete confirmation. The empty catalog must offer a working first-product path, including category setup when needed.

## Direction contract

THESIS: Make apparel styles quick to compare without hiding their operational state; reject the generic dashboard card grid as decoration.

OWN-WORLD: Emission Rail: a graphite working surface, quiet neutral type, and spectral horizontal hairlines that carry selection and stock status. The light option keeps the same rail grammar on a pale neutral ground.

STORY: Staff scan styles, search SKU/color/size, open details, edit only catalog metadata, and use existing audited workflows for stock.

FIRST VIEWPORT: Familiar operations navigation frames the style catalog. A concise search/filter row and Add product action lead into responsive product cards. Each card shows style identity, category, variant count, size/color cues, and available stock; a side drawer holds the selected style's details and actions.

FORM: Emission Rail, assigned lead direction (position 1), seed:23be08a68ec7166c.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Memorable moment and motion

The stock register is the signature: healthy stock uses a solid spectral line, low stock a dashed amber line, and no stock a double red line, always paired with readable text. Hover and keyboard focus lift only the active product card; selection uses a full border and quiet tint, never a one-sided accent. Opening details carries the same register into the drawer. Motion is brief and restrained, with reduced-motion support. A persistent dark/light toggle keeps the Emission Rail identity legible in either mode.

## Unresolved decisions

No product photography was provided; use existing catalog facts and variant color labels rather than invented imagery or claims.
