import geography from './philippines-geography.json'

const normalize = (value: string) => value.trim().toLocaleLowerCase('en-PH')

export const philippineProvinces = geography.provinces

export function getPhilippineCities(province: string) {
  const selectedProvince = geography.provinces.find(
    (entry) => normalize(entry.name) === normalize(province),
  )
  if (!selectedProvince) return []
  return geography.localities
    .filter((locality) => locality.provinceCode === selectedProvince.code)
    .map((locality) => locality.name)
}

export function isPhilippineCityInProvince(province: string, city: string) {
  if (!city.trim()) return false
  const selectedCity = normalize(city)
  return getPhilippineCities(province).some((name) => normalize(name) === selectedCity)
}
