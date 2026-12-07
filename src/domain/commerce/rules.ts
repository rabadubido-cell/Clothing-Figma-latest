import { BusinessRuleError, requireRole } from '@/domain/inventory/rules'
import type { StaffRole } from '@/backend/access/staff'

export type CustomerOrderStatus =
  | 'pending_review'
  | 'accepted'
  | 'preparing'
  | 'in_transit'
  | 'delivered'
  | 'rejected'
  | 'cancelled'

export type CustomerOrderAction =
  | 'accept'
  | 'reject'
  | 'prepare'
  | 'handoff'
  | 'deliver'
  | 'cancel'

const ORDER_TRANSITIONS: Record<
  CustomerOrderAction,
  { from: CustomerOrderStatus[]; to: CustomerOrderStatus; roles: StaffRole[] }
> = {
  accept: {
    from: ['pending_review'],
    to: 'accepted',
    roles: ['sales', 'manager', 'administrator'],
  },
  reject: {
    from: ['pending_review'],
    to: 'rejected',
    roles: ['sales', 'manager', 'administrator'],
  },
  prepare: {
    from: ['accepted'],
    to: 'preparing',
    roles: ['inventory', 'manager', 'administrator'],
  },
  handoff: {
    from: ['preparing'],
    to: 'in_transit',
    roles: ['inventory', 'manager', 'administrator'],
  },
  deliver: {
    from: ['in_transit'],
    to: 'delivered',
    roles: ['sales', 'inventory', 'manager', 'administrator'],
  },
  cancel: {
    from: ['pending_review', 'accepted', 'preparing'],
    to: 'cancelled',
    roles: ['sales', 'manager', 'administrator'],
  },
}

export function transitionCustomerOrder(
  status: CustomerOrderStatus,
  action: CustomerOrderAction,
  role: StaffRole,
): CustomerOrderStatus {
  const transition = ORDER_TRANSITIONS[action]
  requireRole(role, transition.roles)
  if (!transition.from.includes(status)) {
    const verb = {
      accept: 'accepted',
      reject: 'rejected',
      prepare: 'prepared',
      handoff: 'handed to the courier',
      deliver: 'marked delivered',
      cancel: 'cancelled',
    }[action]
    throw new BusinessRuleError(
      `A ${status.replaceAll('_', ' ')} order cannot be ${verb}.`,
    )
  }
  return transition.to
}

const RETURN_WINDOW_MS = 168 * 60 * 60 * 1000

export function isWithinReturnWindow(deliveredAt: string | Date, now: Date) {
  const deliveredTime = new Date(deliveredAt).getTime()
  const currentTime = now.getTime()
  return (
    Number.isFinite(deliveredTime) &&
    Number.isFinite(currentTime) &&
    deliveredTime <= currentTime &&
    currentTime <= deliveredTime + RETURN_WINDOW_MS
  )
}

export function assertStockAvailable(stock: number, reserved: number, quantity: number) {
  if (
    !Number.isInteger(stock) ||
    !Number.isInteger(reserved) ||
    !Number.isInteger(quantity) ||
    stock < 0 ||
    reserved < 0 ||
    quantity <= 0
  ) {
    throw new BusinessRuleError('Stock, reservations, and order quantity must be valid whole numbers.')
  }
  if (stock - reserved < quantity) {
    throw new BusinessRuleError('There is not enough available stock for that quantity.')
  }
}

export function assertReturnQuantity(sold: number, previouslyRequested: number, requested: number) {
  if (
    !Number.isInteger(sold) ||
    !Number.isInteger(previouslyRequested) ||
    !Number.isInteger(requested) ||
    sold < 0 ||
    previouslyRequested < 0 ||
    requested <= 0
  ) {
    throw new BusinessRuleError('Return quantities must be positive whole numbers.')
  }
  if (previouslyRequested + requested > sold) {
    throw new BusinessRuleError('Return quantity cannot exceed the remaining quantity on the order.')
  }
}

export function assertResalableQuantity(received: number, resalable: number) {
  if (
    !Number.isInteger(received) ||
    !Number.isInteger(resalable) ||
    received < 0 ||
    resalable < 0 ||
    resalable > received
  ) {
    throw new BusinessRuleError('Resalable quantity must be between zero and the quantity received.')
  }
}

function toCents(value: number) {
  if (!Number.isFinite(value) || value < 0) {
    throw new BusinessRuleError('Prices must be zero or greater.')
  }
  return Math.round(value * 100)
}

export function calculateOrderTotals(
  items: Array<{ quantity: number; unitPrice: number }>,
  shippingFee: number,
) {
  if (
    items.length === 0 ||
    items.some(({ quantity }) => !Number.isInteger(quantity) || quantity <= 0)
  ) {
    throw new BusinessRuleError('Add at least one valid order item.')
  }

  const subtotalCents = items.reduce(
    (total, item) => total + toCents(item.unitPrice) * item.quantity,
    0,
  )
  const shippingCents = toCents(shippingFee)
  return {
    subtotal: subtotalCents / 100,
    shippingFee: shippingCents / 100,
    total: (subtotalCents + shippingCents) / 100,
  }
}
