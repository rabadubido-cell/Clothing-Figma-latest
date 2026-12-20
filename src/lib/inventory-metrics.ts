export function getThirtyDayVelocity() {
  // placeholder – real DB query would join orders/sales with dates
  return 0
}

export function getReorderPoint(leadDays: number) {
  // simplified: assume average daily sales × lead time + safety stock
  const avgDaily = 5 // would come from DB; placeholder
  const safety = 20
  return Math.ceil(avgDaily * leadDays) + safety
}