import type { SizeSystem } from './sizing'

/**
 * Default variation presets per category. Matching is case-insensitive on the
 * category name so it works regardless of how the category is stored.
 */
export type CategoryPreset = {
  sizes: string[]
  sizeSystem: SizeSystem
  colorAxisDefault: boolean
}

const PRESETS: Record<string, CategoryPreset> = {
  accessories: { sizes: ['One Size'], sizeSystem: 'one_size', colorAxisDefault: false },
  bottoms: {
    sizes: ['28', '30', '32', '34', '36'],
    sizeSystem: 'waist_inch',
    colorAxisDefault: false,
  },
  dresses: {
    sizes: ['S', 'M', 'L', 'XL', 'XXL'],
    sizeSystem: 'apparel_alpha',
    colorAxisDefault: false,
  },
  footwear: {
    sizes: ['38', '39', '40', '41', '42', '43'],
    sizeSystem: 'footwear_eu',
    colorAxisDefault: false,
  },
  outerwear: {
    sizes: ['S', 'M', 'L', 'XL', 'XXL'],
    sizeSystem: 'apparel_alpha',
    colorAxisDefault: false,
  },
  tops: {
    sizes: ['S', 'M', 'L', 'XL', 'XXL'],
    sizeSystem: 'apparel_alpha',
    colorAxisDefault: false,
  },
}

export function categoryPreset(category: string | null | undefined): CategoryPreset | null {
  if (!category) return null
  return PRESETS[category.trim().toLowerCase()] ?? null
}
