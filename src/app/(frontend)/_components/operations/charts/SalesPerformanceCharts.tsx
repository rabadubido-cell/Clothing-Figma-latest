'use client'

import { useMemo, useState } from 'react'
import type { SalesAnalyticsRow } from '@/domain/commerce/sales-analytics'
import {
  filterSalesRange,
  getRevenueScale,
  niceAxisTicks,
  sumNetSalesByCategory,
  sumNetSalesByMonth,
  type SalesRange,
} from '@/domain/commerce/sales-analytics'

const rangeOptions: Array<{ value: SalesRange; label: string }> = [
  { value: 3, label: '3 months' },
  { value: 6, label: '6 months' },
  { value: 9, label: '9 months' },
  { value: 12, label: '12 months' },
  { value: 36, label: '3 years' },
]

const money = (amount: number) =>
  new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount)

const compactMoney = (amount: number) =>
  new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(amount)

function monthLabel(month: string, year = true) {
  const date = new Date(`${month.slice(0, 7)}-01T00:00:00Z`)
  return new Intl.DateTimeFormat('en-PH', {
    month: 'short',
    ...(year ? { year: '2-digit' as const } : {}),
    timeZone: 'UTC',
  }).format(date)
}

function monthIndex(month: string) {
  const [year, value] = month.slice(0, 7).split('-').map(Number)
  return year * 12 + value
}

function NetSalesChart({ rows }: { rows: ReturnType<typeof sumNetSalesByMonth> }) {
  const [hoverIndex, setHoverIndex] = useState<number | null>(null)
  if (!rows.length) {
    return (
      <p className="sales-chart-empty">
        No recorded sales are available in this date range.
      </p>
    )
  }

  const width = 760
  const height = 270
  const left = 78
  const right = 18
  const top = 18
  const bottom = 38
  const plotWidth = width - left - right
  const plotHeight = height - top - bottom
  const revenueScale = getRevenueScale(rows.map((row) => row.netRevenue))
  const ticks = niceAxisTicks(revenueScale.min, revenueScale.max, 4)
  const axisMin = ticks[0]
  const axisMax = ticks[ticks.length - 1]
  const axisSpan = Math.max(1, axisMax - axisMin)
  const yForValue = (value: number) => top + ((axisMax - value) / axisSpan) * plotHeight
  const firstMonth = monthIndex(rows[0].month)
  const lastMonth = monthIndex(rows[rows.length - 1].month)
  const monthSpan = Math.max(1, lastMonth - firstMonth)
  const points = rows.map((row) => ({
    ...row,
    x: left + ((monthIndex(row.month) - firstMonth) / monthSpan) * plotWidth,
    y: yForValue(row.netRevenue),
  }))
  const segments: typeof points[] = []
  for (const point of points) {
    const previousSegment = segments[segments.length - 1]
    const previous = previousSegment?.[previousSegment.length - 1]
    if (previous && monthIndex(point.month) - monthIndex(previous.month) > 1) {
      segments.push([point])
    } else if (previousSegment) {
      previousSegment.push(point)
    } else {
      segments.push([point])
    }
  }
  const labelIndices = [...new Set([0, Math.floor((points.length - 1) / 2), points.length - 1])]
  const hovered = hoverIndex != null ? points[hoverIndex] : null
  const tooltipWidth = 200
  const tooltipX = hovered ? Math.min(Math.max(hovered.x + 8, left), width - right - tooltipWidth) : 0
  const handleMove = (event: React.PointerEvent<SVGRectElement>) => {
    const svg = event.currentTarget.ownerSVGElement
    if (!svg) return
    const rect = svg.getBoundingClientRect()
    const viewX = ((event.clientX - rect.left) / rect.width) * width
    let nearest = 0
    let best = Infinity
    points.forEach((point, index) => {
      const distance = Math.abs(point.x - viewX)
      if (distance < best) {
        best = distance
        nearest = index
      }
    })
    setHoverIndex(nearest)
  }

  return (
    <>
      <div className="sales-line-wrap">
        <svg
          aria-describedby="sales-trend-description"
          aria-labelledby="sales-trend-title"
          className="sales-line-chart"
          role="img"
          viewBox={`0 0 ${width} ${height}`}
        >
          <title id="sales-trend-title">Monthly net sales in Philippine pesos</title>
          <desc id="sales-trend-description">
            Recorded months only. Canceled sales are excluded and returned revenue is deducted.
          </desc>
          {ticks.map((tick) => {
            const y = yForValue(tick)
            return (
              <g key={tick}>
                <line className="sales-chart-gridline" x1={left} x2={width - right} y1={y} y2={y} />
                <text className="sales-chart-axis-label" textAnchor="end" x={left - 10} y={y + 4}>
                  {compactMoney(tick)}
                </text>
              </g>
            )
          })}
          {segments.map((segment, index) =>
            segment.length > 1 ? (
              <polyline
                className="sales-chart-line"
                key={`segment-${index}`}
                points={segment.map((point) => `${point.x},${point.y}`).join(' ')}
              />
            ) : null,
          )}
          {points.map((point) => (
            <circle
              className="sales-chart-point"
              cx={point.x}
              cy={point.y}
              key={point.month}
              r="4"
            />
          ))}
          {labelIndices.map((index) => {
            const point = points[index]
            return (
              <text
                className="sales-chart-axis-label"
                key={point.month}
                textAnchor={index === 0 ? 'start' : index === points.length - 1 ? 'end' : 'middle'}
                x={point.x}
                y={height - 10}
              >
                {monthLabel(point.month)}
              </text>
            )
          })}
        <rect
          fill="transparent"
          height={plotHeight}
          onPointerLeave={() => setHoverIndex(null)}
          onPointerMove={handleMove}
          width={plotWidth}
          x={left}
          y={top}
        />
        {hovered && (
          <g pointerEvents="none">
            <line
              stroke="currentColor"
              strokeOpacity={0.25}
              x1={hovered.x}
              x2={hovered.x}
              y1={top}
              y2={top + plotHeight}
            />
            <circle cx={hovered.x} cy={hovered.y} fill="var(--ops-accent)" r={4} />
            <rect
              fill="rgba(15,23,42,0.94)"
              height={54}
              rx={8}
              width={tooltipWidth}
              x={tooltipX}
              y={top}
            />
            <text fill="#fff" fontSize={13} x={tooltipX + 10} y={top + 22}>
              {monthLabel(hovered.month)}
            </text>
            <text fill="#fff" fontSize={13} fontWeight={600} x={tooltipX + 10} y={top + 42}>
              {money(hovered.netRevenue)}
            </text>
          </g>
        )}
        </svg>
      </div>
      <details className="chart-data-details">
        <summary>View monthly net sales as a table</summary>
        <div className="chart-data-scroll">
          <table className="chart-data-table">
            <thead>
              <tr>
                <th scope="col">Month</th>
                <th scope="col">Net sales</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.month}>
                  <th scope="row">{monthLabel(row.month)}</th>
                  <td>{money(row.netRevenue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  )
}

export function SalesPerformanceCharts({ data }: { data: SalesAnalyticsRow[] }) {
  const [range, setRange] = useState<SalesRange>(12)
  const rows = useMemo(() => filterSalesRange(data, range), [data, range])
  const byCategory = useMemo(() => sumNetSalesByCategory(rows), [rows])
  const byMonth = useMemo(() => sumNetSalesByMonth(rows), [rows])
  const categoryScale = getRevenueScale(byCategory.map((row) => row.netRevenue))

  return (
    <section aria-labelledby="sales-performance-title" className="surface sales-performance">
      <header className="sales-performance-heading">
        <div>
          <h2 id="sales-performance-title">Sales performance</h2>
          <p>Net recorded sales by category and month, after returned sales are deducted.</p>
        </div>
        <div aria-label="Sales history range" className="sales-range-options" role="group">
          {rangeOptions.map((option) => (
            <button
              aria-pressed={range === option.value}
              className="sales-range-option"
              data-selected={range === option.value}
              key={option.value}
              onClick={() => setRange(option.value)}
              type="button"
            >
              {option.label}
            </button>
          ))}
        </div>
      </header>
      <div className="sales-performance-grid">
        <figure aria-labelledby="category-sales-title" className="sales-chart-card">
          <figcaption>
            <h3 id="category-sales-title">Net revenue by category</h3>
            <p>Philippine pesos · {rows.length ? `${byCategory.length} categories` : 'no sales'}</p>
          </figcaption>
          {byCategory.length ? (
            <ol className="sales-category-bars">
              {byCategory.map((row) => (
                <li key={row.category}>
                  <div className="sales-category-bar-heading">
                    <span>{row.category}</span>
                    <strong>{money(row.netRevenue)}</strong>
                  </div>
                  <div
                    aria-label={`${row.category}: ${money(row.netRevenue)} net revenue`}
                    className="sales-category-bar-track"
                    role="img"
                  >
                    <i aria-hidden="true" style={{ left: `${categoryScale.zeroPosition}%` }} />
                    <span
                      data-negative={row.netRevenue < 0}
                      style={{
                        left: `${Math.min(categoryScale.zeroPosition, categoryScale.zeroPosition + (row.netRevenue / categoryScale.span) * 100)}%`,
                        width: `${(Math.abs(row.netRevenue) / categoryScale.span) * 100}%`,
                      }}
                    />
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="sales-chart-empty">No recorded sales are available in this date range.</p>
          )}
          <details className="chart-data-details">
            <summary>View category totals as a table</summary>
            <div className="chart-data-scroll">
              <table className="chart-data-table">
                <thead>
                  <tr>
                    <th scope="col">Category</th>
                    <th scope="col">Net revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {byCategory.map((row) => (
                    <tr key={row.category}>
                      <th scope="row">{row.category}</th>
                      <td>{money(row.netRevenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </figure>
        <figure aria-labelledby="monthly-sales-title" className="sales-chart-card">
          <figcaption>
            <h3 id="monthly-sales-title">Monthly net sales</h3>
            <p>Recorded months only · gaps are left empty</p>
          </figcaption>
          <NetSalesChart rows={byMonth} />
        </figure>
      </div>
    </section>
  )
}
