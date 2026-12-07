import { describe, expect, it } from 'vitest'
import {
  getPhilippineCities,
  isPhilippineCityInProvince,
  philippineProvinces,
} from './philippines-geography'

describe('Philippine address geography', () => {
  it('includes all PSGC provinces and the additional shipping areas', () => {
    expect(philippineProvinces).toHaveLength(84)
    expect(philippineProvinces.map((province) => province.name)).toContain('Metro Manila (NCR)')
    expect(philippineProvinces.map((province) => province.name)).toContain('Isabela City')
    expect(philippineProvinces.map((province) => province.name)).toContain('Cotabato City')
  })

  it('lists NCR cities and municipalities under the selected area', () => {
    expect(getPhilippineCities('Metro Manila (NCR)')).toContain('Makati City')
    expect(getPhilippineCities('Metro Manila (NCR)')).toContain('Pateros')
  })

  it('accepts a city only when it belongs to the selected province', () => {
    expect(isPhilippineCityInProvince('Cebu', 'Cebu City')).toBe(true)
    expect(isPhilippineCityInProvince('Cebu', 'Makati City')).toBe(false)
    expect(isPhilippineCityInProvince('cebu', '  Cebu City  ')).toBe(true)
  })
})
