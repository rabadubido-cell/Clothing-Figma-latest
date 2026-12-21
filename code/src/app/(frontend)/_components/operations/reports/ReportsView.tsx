import { FileBarChart } from 'lucide-react'
import { type OperationsData } from '@/backend/operations/data'
import { Status } from '../WorkspacePrimitives'

export function ReportsView({
  data,
  onNotice,
  role,
}: {
  data: OperationsData
  onNotice: (message: string) => void
  role: string
}) {
  const reports = [
    [
      'Stock by variant and location',
      'Available, reserved, inbound, and reorder quantities',
      'Inventory',
    ],
    ['Broken size runs', 'Missing or low sizes grouped by style and color', 'Merchandising'],
    ['Sales by channel', 'Website, social, marketplace, and wholesale demo states', 'Sales'],
    ['Work in progress', 'Units and material allocation by production stage', 'Production'],
    ['Supplier performance', 'Lead time, MOQ, receiving, and demo on-time rate', 'Procurement'],
    ['Purchase orders', 'Value, approval, outstanding units, and landed costs', 'Procurement'],
    ['Returns', 'Condition, destination, and restock outcome', 'Sales'],
    ['Landed costs', 'Estimated and confirmed additional cost allocation', 'Finance'],
  ]
  const visibleReports =
    role === 'sales'
      ? reports.filter(([, , group]) => group === 'Sales' || group === 'Merchandising')
      : reports
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {visibleReports.map(([title, detail, group], index) => (
        <button
          className="report-row"
          key={title}
          onClick={() => onNotice(`${title} report opened with demo filters.`)}
        >
          <span className="report-icon">
            <FileBarChart size={18} />
          </span>
          <span className="min-w-0 flex-1 text-left">
            <strong>{title}</strong>
            <small>{detail}</small>
          </span>
          <span className="text-right">
            <Status value={group} />
            <small className="mt-2">{index % 3 === 0 ? data.variants.length : 'Demo'}</small>
          </span>
        </button>
      ))}
    </div>
  )
}
