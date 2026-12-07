import { describe, expect, it } from 'vitest'
import { displayedSize, isSizeSystem, sizeSystemsForCategory } from './sizing'

describe('catalog size systems', () => {
  it('keeps footwear and apparel systems separate', () => {
    expect(sizeSystemsForCategory('Footwear')).toContain('footwear_eu')
    expect(sizeSystemsForCategory('Footwear')).not.toContain('apparel_eu')
    expect(sizeSystemsForCategory('Tops')).toContain('apparel_eu')
  })

  it('uses only explicit equivalents and falls back to the native size', () => {
    expect(
      displayedSize('40', 'footwear_eu', { footwear_uk: '6' }, 'footwear_uk'),
    ).toEqual({ label: '6', system: 'footwear_uk' })
    expect(displayedSize('40', 'footwear_eu', {}, 'footwear_uk')).toEqual({
      label: '40',
      system: 'footwear_eu',
    })
  })

  it('rejects unknown size systems', () => {
    expect(isSizeSystem('footwear_eu')).toBe(true)
    expect(isSizeSystem('unverified_system')).toBe(false)
  })
})
