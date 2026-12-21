import { BusinessRuleError } from '@/domain/inventory/rules'

export type Input = Record<string, unknown>

export const idOf = (value: unknown) =>
  typeof value === 'string' || typeof value === 'number'
    ? String(value)
    : value && typeof value === 'object' && 'id' in value
      ? String(value.id)
      : ''

export const text = (input: Input, field: string) => {
  const value = input[field]
  if (typeof value !== 'string' || !value.trim()) {
    throw new BusinessRuleError(`Enter ${field.replaceAll(/([A-Z])/g, ' $1').toLowerCase()}.`)
  }
  return value.trim()
}

export const integer = (input: Input, field: string) => {
  const value = input[field]
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    throw new BusinessRuleError(`${field} must be a whole number.`)
  }
  return value
}

export const nonnegativeNumber = (input: Input, field: string) => {
  const value = input[field]
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new BusinessRuleError(`${field} must be zero or greater.`)
  }
  return value
}

export const nonnegativeInteger = (input: Input, field: string) => {
  const value = integer(input, field)
  if (value < 0) throw new BusinessRuleError(`${field} cannot be negative.`)
  return value
}
