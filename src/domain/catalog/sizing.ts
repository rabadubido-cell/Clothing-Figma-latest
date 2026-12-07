export const sizeSystems = [
  'apparel_alpha',
  'apparel_us',
  'apparel_uk',
  'apparel_eu',
  'waist_inch',
  'footwear_us',
  'footwear_uk',
  'footwear_eu',
  'unspecified',
  'one_size',
] as const

export type SizeSystem = (typeof sizeSystems)[number]

const apparelSystems: SizeSystem[] = [
  'apparel_alpha',
  'apparel_us',
  'apparel_uk',
  'apparel_eu',
  'waist_inch',
  'unspecified',
  'one_size',
]

const footwearSystems: SizeSystem[] = ['footwear_us', 'footwear_uk', 'footwear_eu', 'unspecified']

export function isSizeSystem(value: unknown): value is SizeSystem {
  return typeof value === 'string' && sizeSystems.includes(value as SizeSystem)
}

export function normalizeSizeLabel(system: SizeSystem, value: string): string {
  const label = value.trim()
  if (system === 'apparel_alpha') return label.toUpperCase()
  if (system === 'one_size') return 'One Size'
  return label
}

export function sizeSystemsForCategory(category: string): SizeSystem[] {
  return /footwear|shoe/i.test(category) ? footwearSystems : apparelSystems
}

export function sizeSystemLabel(system: SizeSystem): string {
  switch (system) {
    case 'apparel_alpha':
      return 'International alpha'
    case 'apparel_us':
    case 'footwear_us':
      return 'US'
    case 'apparel_uk':
    case 'footwear_uk':
      return 'UK'
    case 'apparel_eu':
    case 'footwear_eu':
      return 'EU'
    case 'waist_inch':
      return 'Waist (in)'
    case 'unspecified':
      return 'Unspecified legacy'
    case 'one_size':
      return 'One Size'
  }
}

export function displayedSize(
  size: string,
  nativeSystem: SizeSystem,
  equivalents: Record<string, string>,
  requestedSystem: SizeSystem,
): { label: string; system: SizeSystem } {
  if (requestedSystem === nativeSystem) return { label: size, system: nativeSystem }

  const equivalent = equivalents[requestedSystem]
  return equivalent
    ? { label: equivalent, system: requestedSystem }
    : { label: size, system: nativeSystem }
}
