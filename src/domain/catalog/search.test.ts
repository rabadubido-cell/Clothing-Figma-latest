import { describe, expect, it } from 'vitest'
import { matchesCatalogProductQuery } from './search'

const product = {
  name: 'Linen Button-Down',
  styleCode: 'STYLE-0038',
  category: 'Tops',
}

const variants = [
  { sku: 'LIN-001', color: 'Sand', size: 'XXL' },
  { sku: 'LIN-002', color: 'Navy', size: 'L' },
]

describe('catalog search', () => {
  it('matches style metadata and variant SKU, color, or size', () => {
    for (const query of ['linen', 'style-0038', 'lin-001', 'sand', 'XXL', 'navy']) {
      expect(matchesCatalogProductQuery(product, variants, query)).toBe(true)
    }

    expect(matchesCatalogProductQuery(product, variants, 'nonexistent')).toBe(false)
  })

  it('keeps the catalog visible for a blank query', () => {
    expect(matchesCatalogProductQuery(product, variants, '  ')).toBe(true)
  })
})
