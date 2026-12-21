export function Metric({
  label,
  value,
  detail,
  alert,
}: {
  label: string
  value: number
  detail: string
  alert?: boolean
}) {
  return (
    <div className="metric">
      <p>{label}</p>
      <strong className={`tabular ${alert ? 'text-amber-600' : ''}`}>{value}</strong>
      <span>{detail}</span>
    </div>
  )
}

export function SimpleChart() {
  const points = '0,92 42,80 84,84 126,58 168,64 210,40 252,48 294,24 336,30 378,12'
  return (
    <div
      className="chart-shell"
      role="img"
      aria-label="Available inventory increased over the last eight weeks"
    >
      <div className="chart-grid" />
      <svg preserveAspectRatio="none" viewBox="0 0 378 110">
        <defs>
          <linearGradient id="area" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#0f766e" stopOpacity=".2" />
            <stop offset="100%" stopColor="#0f766e" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={`M ${points} L 378,110 L 0,110 Z`} fill="url(#area)" />
        <polyline
          fill="none"
          points={points}
          stroke="#0f766e"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="2.5"
        />
      </svg>
      <div className="chart-axis">
        <span>Sep 16</span>
        <span>Oct 14</span>
        <span>Nov 14</span>
      </div>
    </div>
  )
}

export function ChartLegend({ color, label, value }: { color: string; label: string; value: number }) {
  return (
    <div className="flex items-center gap-3">
      <span className={`size-2.5 rounded-full ${color}`} />
      <span className="flex-1 text-sm text-slate-600">{label}</span>
      <strong className="tabular">{value}</strong>
    </div>
  )
}
