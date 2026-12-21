export type SalesAnalyticsRow = {
  month: string
  category: string
  grossRevenue: number
  returnedRevenue: number
  netRevenue: number
  salesCount: number
}

export type SalesRange = 3 | 6 | 9 | 12 | 36

export function getRevenueScale(values: number[]) {
  const min = Math.min(0, ...values)
  const max = Math.max(0, ...values)
  const span = Math.max(1, max - min)
  return { min, max, span, zeroPosition: (-min / span) * 100 }
}

/** Rounded axis tick values that adapt to the data range (1/2/5 × 10ⁿ steps). */
export function niceAxisTicks(min: number, max: number, count = 4): number[] {
  const span = Math.max(1, max - min)
  const rough = span / count
  const pow = 10 ** Math.floor(Math.log10(rough))
  const n = rough / pow
  const step = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow
  const start = Math.floor(min / step) * step
  const end = Math.ceil(max / step) * step
  const ticks: number[] = []
  for (let value = start; value <= end + step / 2; value += step) {
    ticks.push(Math.round(value * 1000) / 1000)
  }
  return ticks.length ? ticks : [0, 1]
}

export function filterSalesRange(
  rows: SalesAnalyticsRow[],
  range: SalesRange,
  now: Date = new Date(),
) {
  const firstMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - range + 1, 1))
  const firstKey = `${firstMonth.getUTCFullYear()}-${String(firstMonth.getUTCMonth() + 1).padStart(2, '0')}`
  const currentKey = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`

  return rows
    .filter((row) => {
      const monthKey = row.month.slice(0, 7)
      return monthKey >= firstKey && monthKey <= currentKey
    })
    .slice()
    .sort((left, right) =>
      left.month === right.month
        ? left.category.localeCompare(right.category)
        : left.month.localeCompare(right.month),
    )
}

export function sumNetSalesByMonth(rows: SalesAnalyticsRow[]) {
  const months = new Map<string, number>()
  for (const row of rows) {
    months.set(row.month, (months.get(row.month) ?? 0) + row.netRevenue)
  }
  return [...months].map(([month, netRevenue]) => ({ month, netRevenue }))
}

export function sumNetSalesByCategory(rows: SalesAnalyticsRow[]) {
  const categories = new Map<string, number>()
  for (const row of rows) {
    categories.set(row.category, (categories.get(row.category) ?? 0) + row.netRevenue)
  }
  return [...categories]
    .map(([category, netRevenue]) => ({ category, netRevenue }))
    .sort(
      (left, right) =>
        right.netRevenue - left.netRevenue || left.category.localeCompare(right.category),
    )
}
