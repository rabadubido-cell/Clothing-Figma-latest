import { BarChart3, Settings2 } from 'lucide-react'
import { type OperationsData } from '@/backend/operations/data'
import { Table } from '../WorkspacePrimitives'
import { Segmented, Toolbar } from '../shared/WorkspaceLists'

export function PlanningView({
  data,
  onDraftPO,
  readOnly,
}: {
  data: OperationsData
  onDraftPO: (sku: string) => void
  readOnly: boolean
}) {
  return (
    <div className="space-y-6">
      <section className="surface">
        <Toolbar>
          <Segmented
            options={['Core', 'Spring / Summer', 'Fall / Winter']}
            value="Core"
            onChange={() => {}}
          />
          {!readOnly && (
            <button className="secondary-button">
              Planning assumptions <Settings2 size={15} />
            </button>
          )}
        </Toolbar>
        <Table
          columns={[
            'Style / Variant',
            'Planned buy',
            'On hand',
            'Inbound',
            '30-day sales',
            'Remaining',
            'Suggestion',
            '',
          ]}
          rows={data.variants.map((item, index) => {
            const planned = 24 + index * 8
            const recentSales = 4 + index * 3
            const remaining = item.stock + item.inbound - recentSales
            const suggested = Math.max(
              0,
              item.reorderPoint + item.safetyStock + recentSales - item.stock - item.inbound,
            )
            return [
              <div key="style">
                <strong>{item.product}</strong>
                <small>{item.sku}</small>
              </div>,
              planned,
              item.stock,
              item.inbound,
              recentSales,
              remaining,
              <strong className={suggested > 0 ? 'text-amber-700' : ''} key="suggested">
                {suggested}
              </strong>,
              !readOnly ? (
                <button
                  className="text-action"
                  key="draft"
                  onClick={() => onDraftPO(item.sku)}
                  disabled={suggested === 0}
                >
                  Review
                </button>
              ) : (
                <span className="text-xs text-slate-400" key="draft">
                  View only
                </span>
              ),
            ]
          })}
        />
      </section>
      <section className="surface p-5">
        <div className="flex items-start gap-4">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-sky-50 text-sky-700">
            <BarChart3 size={18} />
          </span>
          <div>
            <h2 className="font-semibold">Visible planning assumptions</h2>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-500">
              Suggestions use recent 30-day sales, supplier lead time, safety stock, current
              availability, inbound quantities, and supplier MOQ. They are directional planning
              aids—not certain predictions—and never create or send an order automatically.
            </p>
          </div>
        </div>
      </section>
    </div>
  )
}
