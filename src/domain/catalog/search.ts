type ProductSearchFields = {
  name: string
  styleCode: string
  category: string
}

type VariantSearchFields = {
  sku: string
  color: string
  size: string
}

export function matchesCatalogProductQuery(
  product: ProductSearchFields,
  variants: VariantSearchFields[],
  query: string,
) {
  const needle = query.trim().toLowerCase()
  if (!needle) return true

  return `${product.name} ${product.styleCode} ${product.category} ${variants
    .map((variant) => `${variant.sku} ${variant.color} ${variant.size}`)
    .join(' ')}`
    .toLowerCase()
    .includes(needle)
}
