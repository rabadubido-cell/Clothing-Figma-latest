import { describe, expect, it } from 'vitest'
import { BusinessRuleError } from '@/domain/inventory/rules'
import {
  assertResalableQuantity,
  assertReturnQuantity,
  assertStockAvailable,
  calculateOrderTotals,
  isWithinReturnWindow,
  transitionCustomerOrder,
} from './rules'

describe('customer order rules', () => {
  it('moves orders only through the specified staff workflow', () => {
    expect(transitionCustomerOrder('pending_review', 'accept', 'sales')).toBe('accepted')
    expect(transitionCustomerOrder('accepted', 'prepare', 'inventory')).toBe('preparing')
    expect(transitionCustomerOrder('preparing', 'handoff', 'inventory')).toBe('in_transit')
    expect(() => transitionCustomerOrder('in_transit', 'cancel', 'manager')).toThrow(
      BusinessRuleError,
    )
    expect(() => transitionCustomerOrder('pending_review', 'accept', 'inventory')).toThrow(
      BusinessRuleError,
    )
  })

  it('allows returns through exactly 168 hours after delivery', () => {
    const deliveredAt = new Date('2026-01-01T00:00:00.000Z')
    expect(
      isWithinReturnWindow(deliveredAt, new Date('2026-01-08T00:00:00.000Z')),
    ).toBe(true)
    expect(
      isWithinReturnWindow(deliveredAt, new Date('2026-01-08T00:00:00.001Z')),
    ).toBe(false)
    expect(
      isWithinReturnWindow(deliveredAt, new Date('2025-12-31T23:59:59.999Z')),
    ).toBe(false)
  })

  it('reserves stock before handoff and blocks duplicate or excess returns', () => {
    expect(() => assertStockAvailable(8, 6, 3)).toThrow(BusinessRuleError)
    expect(() => assertStockAvailable(8, 6, 2)).not.toThrow()
    expect(() => assertReturnQuantity(3, 2, 2)).toThrow(BusinessRuleError)
    expect(() => assertReturnQuantity(3, 2, 1)).not.toThrow()
    expect(() => assertResalableQuantity(2, 3)).toThrow(BusinessRuleError)
    expect(() => assertResalableQuantity(2, 1)).not.toThrow()
  })

  it('rounds each line and the shipping fee to PHP centavos', () => {
    expect(
      calculateOrderTotals(
        [
          { quantity: 2, unitPrice: 19.9 },
          { quantity: 1, unitPrice: 24 },
        ],
        5.5,
      ),
    ).toEqual({ subtotal: 63.8, shippingFee: 5.5, total: 69.3 })
  })
})
