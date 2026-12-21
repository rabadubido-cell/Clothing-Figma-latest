import { AlertTriangle, Plus, ShoppingBag } from 'lucide-react'
import { type OperationsData } from '@/backend/operations/data'
import { formatDate, Status, Table } from '../WorkspacePrimitives'
import { Segmented, Toolbar } from '../shared/WorkspaceLists'
import { money } from '../shared/workspace-labels'

export function SalesReturnsView({
  data,
  onReturn,
  onNotice,
  readOnly,
}: {
  data: OperationsData
  onReturn: (reference: string) => void
  onNotice: (message: string) => void
  readOnly: boolean
}) {
  return (
    <div className="space-y-6">
      <section className="surface">
        <Toolbar>
          <Segmented
            options={['All sales', 'Website', 'Social', 'Marketplace']}
            value="All sales"
            onChange={() => {}}
          />
          {!readOnly && (
            <button
              className="primary-button"
              onClick={() => onNotice('Demo sale recorded. Available stock decreased by 1.')}
            >
              <Plus size={15} /> Record sale
            </button>
          )}
        </Toolbar>
        <Table
          columns={['Order', 'Channel', 'Date', 'Items', 'Total', 'Order status', 'Demo sync', '']}
          rows={data.sales.map((sale) => [
            <strong key="order">{sale.reference}</strong>,
            sale.channel,
            formatDate(sale.date),
            sale.itemCount,
            money(sale.total),
            <Status key="status" value={sale.status} />,
            <Status key="sync" value={sale.syncStatus} />,
            !readOnly ? (
              <button className="text-action" key="return" onClick={() => onReturn(sale.reference)}>
                Process return
              </button>
            ) : (
              <span className="text-xs text-slate-400" key="return">
                View only
              </span>
            ),
          ])}
        />
      </section>
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="surface p-5">
          <h2 className="font-semibold text-slate-950">Channel availability rule</h2>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            Demo sale allocation reduces available inventory at the configured location while
            preserving on-hand and reserved quantities as separate values.
          </p>
          <div className="mt-5 space-y-3">
            {['Website', 'Instagram Shop', 'Shopee'].map((channel, index) => (
              <div className="flex items-center gap-3" key={channel}>
                <span className="grid size-8 place-items-center rounded-lg bg-slate-100 text-slate-600">
                  <ShoppingBag size={14} />
                </span>
                <span className="flex-1 text-sm font-medium">{channel}</span>
                <Status value={index === 0 ? 'Connected (Demo)' : 'Review (Demo)'} />
              </div>
            ))}
          </div>
        </section>
        <section className="surface p-5">
          <h2 className="font-semibold text-slate-950">Return routing</h2>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            Sellable items return to available stock. Damaged or inspection-needed items route to
            Returns Processing Hub and do not increase sellable availability.
          </p>
          <div className="mt-5 flex items-center gap-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
            <AlertTriangle size={17} />2 returned units are awaiting inspection.
          </div>
        </section>
      </div>
    </div>
  )
}
