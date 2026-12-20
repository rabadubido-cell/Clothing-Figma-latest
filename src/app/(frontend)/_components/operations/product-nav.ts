// Shared product-navigation bridge so any SKU cell can open the product-details
// drawer without prop-drilling through every panel. OperationsApp configures it.
type OpenProduct = (productId: string) => void

let openProduct: OpenProduct | null = null
let skuToProduct = new Map<string, string>()

export function configureProductNav(
  open: OpenProduct,
  variants: Array<{ sku: string; productId: string }>,
) {
  openProduct = open
  skuToProduct = new Map(variants.map((variant) => [variant.sku, variant.productId]))
}

export function productIdForSku(sku: string) {
  return skuToProduct.get(sku)
}

export function openProductById(productId: string) {
  openProduct?.(productId)
}
