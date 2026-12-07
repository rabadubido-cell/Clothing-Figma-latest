import { describe, expect, it } from 'vitest'
import {
  filterSalesRange,
  getRevenueScale,
  sumNetSalesByCategory,
  sumNetSalesByMonth,
  type SalesAnalyticsRow,
} from './sales-analytics'

const history: SalesAnalyticsRow[] = [
  {
    month: '2025-11-01',
    category: 'Tops',
    grossRevenue: 1200,
    returnedRevenue: 0,
    netRevenue: 1200,
    salesCount: 2,
  },
  {
    month: '2025-12-01',
    category: 'Tops',
    grossRevenue: 800,
    returnedRevenue: 800,
    netRevenue: 0,
    salesCount: 1,
  },
  {
    month: '2026-02-01',
    category: 'Bottoms',
    grossRevenue: 2500,
    returnedRevenue: 0,
    netRevenue: 2500,
    salesCount: 3,
  },
  {
    month: '2026-03-01',
    category: 'Dresses',
    grossRevenue: 100,
    returnedRevenue: 160,
    netRevenue: -60,
    salesCount: 1,
  },
  {
    month: '2026-12-01',
    category: 'Tops',
    grossRevenue: 900,
    returnedRevenue: 0,
    netRevenue: 900,
    salesCount: 1,
  },
]

describe('sales analytics ranges', () => {
  it('scales positive and negative revenue around a visible zero baseline', () => {
    expect(getRevenueScale([100, -50])).toEqual({
      min: -50,
      max: 100,
      span: 150,
      zeroPosition: (50 / 150) * 100,
    })
  })

  it('keeps only available months in the selected rolling window, including the current partial month', () => {
    const filtered = filterSalesRange(history, 12, new Date('2026-12-07T12:00:00Z'))

    expect(filtered.map((row) => row.month)).toEqual([
      '2026-02-01',
      '2026-03-01',
      '2026-12-01',
    ])
  })

  it('aggregates net category and month values without filling gaps', () => {
    expect(sumNetSalesByCategory(history)).toEqual([
      { category: 'Bottoms', netRevenue: 2500 },
      { category: 'Tops', netRevenue: 2100 },
      { category: 'Dresses', netRevenue: -60 },
    ])
    expect(sumNetSalesByMonth(history)).toEqual([
      { month: '2025-11-01', netRevenue: 1200 },
      { month: '2025-12-01', netRevenue: 0 },
      { month: '2026-02-01', netRevenue: 2500 },
      { month: '2026-03-01', netRevenue: -60 },
      { month: '2026-12-01', netRevenue: 900 },
    ])
  })
})
