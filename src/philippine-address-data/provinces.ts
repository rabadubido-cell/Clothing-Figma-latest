const provinceJson = require('../philippine-address-data/province.json')
const cityJson = require('../philippine-address-data/city.json')
const barangayJson = require('../philippine-address-data/barangay.json')

type CityRow = {
  city_code: string
  city_name: string
  province_code: string
  psgc_code: string
  region_desc: string
}
type BarangayRow = {
  brgy_code: string
  brgy_name: string
  city_code: string
  province_code: string
  region_code: string
}
type ProvinceRow = {
  province_code: string
  province_name: string
  psgc_code: string
  region_code: string
}

const cityToBarangays: Record<string, string[]> = {}
;(barangayJson as BarangayRow[]).forEach((b) => {
  ;(cityToBarangays[b.city_code] ??= []).push(b.brgy_name)
})

const provinceToCities: Record<string, { code: string; name: string; barangays: string[] }[]> = {}
;(cityJson as CityRow[]).forEach((c) => {
  ;(provinceToCities[c.province_code] ??= []).push({
    code: c.city_code,
    name: c.city_name,
    barangays: cityToBarangays[c.city_code] ?? [],
  })
})

const provinces: {
  code: string
  name: string
  cities: { code: string; name: string; barangays: string[] }[]
}[] = []
;(provinceJson as ProvinceRow[]).forEach((p) => {
  provinces.push({
    code: p.province_code,
    name: p.province_name,
    cities: provinceToCities[p.province_code] ?? [],
  })
})

export { provinces }

const normalize = (value: string) => value.trim().toLocaleLowerCase('en-PH')

/** Match a province by its PSGC code or its name. */
export function findProvince(value: string) {
  const trimmed = value.trim()
  return provinces.find(
    (province) => province.code === trimmed || normalize(province.name) === normalize(value),
  )
}

/** City names for a province (by code or name). */
export function citiesForProvince(provinceValue: string) {
  return findProvince(provinceValue)?.cities ?? []
}

/** Barangay names for a province + city (matched by name). */
export function barangaysForCity(provinceValue: string, cityName: string) {
  const city = citiesForProvince(provinceValue).find(
    (entry) => normalize(entry.name) === normalize(cityName),
  )
  return city?.barangays ?? []
}

/** True when `city` belongs to the province given by code or name. */
export function isCityInProvince(provinceValue: string, city: string) {
  if (!city.trim()) return false
  const key = normalize(city)
  return citiesForProvince(provinceValue).some((entry) => normalize(entry.name) === key)
}
