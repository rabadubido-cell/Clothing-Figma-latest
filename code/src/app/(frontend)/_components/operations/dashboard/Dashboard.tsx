import Link from 'next/link'
import { AlertTriangle, Truck } from 'lucide-react'
import { type OperationsData } from '@/backend/operations/data'
import { formatDate, human, SectionHeading, Status } from '../WorkspacePrimitives'
import { DataList } from '../shared/WorkspaceLists'
import { money } from '../shared/workspace-labels'
import { Metric, SimpleChart, ChartLegend } from './DashboardCharts'

export function Dashboard({
  data,
  totalUnits,
  reservedUnits,
  inboundUnits,
  wipUnits,
  lowStock,
  onDraftPO,
  role,
}: {
  data: OperationsData
  totalUnits: number
  reservedUnits: number
  inboundUnits: number
  wipUnits: number
  lowStock: OperationsData['variants']
  onDraftPO: (sku: string) => void
  role: string
}) {
  const brokenRuns = new Set(lowStock.map((item) => item.productId)).size
  if (role !== 'administrator') {
    return (
      <RoleDashboard
        data={data}
        inboundUnits={inboundUnits}
        lowStock={lowStock}
        reservedUnits={reservedUnits}
        role={role}
        totalUnits={totalUnits}
        wipUnits={wipUnits}
      />
    )
  }
  return (
    <div className="space-y-6">
      <section aria-label="Inventory summary" className="kpi-band">
        <Metric label="Units in stock" value={totalUnits} detail={`${reservedUnits} reserved`} />
        <Metric
          label="Low-stock variants"
          value={lowStock.length}
          detail={`${brokenRuns} broken size runs`}
          alert
        />
        <Metric
          label="Active staff"
          value={data.users.filter((staff) => staff.status === 'active').length}
          detail="Role and access health"
        />
        <Metric
          label="Open purchase orders"
          value={
            data.purchaseOrders.filter((po) => !['received', 'rejected'].includes(po.status)).length
          }
          detail={`${inboundUnits} units inbound`}
        />
        <Metric
          label="WIP units"
          value={wipUnits}
          detail={`${data.workOrders.length} work orders`}
        />
        <Metric
          label="30-day sales"
          value={data.sales.reduce((sum, sale) => sum + sale.itemCount, 0)}
          detail={`${money(data.sales.reduce((sum, sale) => sum + sale.total, 0))} gross`}
        />
      </section>

      <div className="grid gap-6 xl:grid-cols-[1.42fr_.58fr]">
        <section className="surface">
          <SectionHeading
            action={<Link href="/inventory">View all inventory</Link>}
            subtitle="Availability trend across active locations"
            title="Inventory health"
          />
          <div className="grid gap-6 px-5 pb-5 md:grid-cols-[1.25fr_.75fr]">
            <SimpleChart />
            <div className="space-y-3">
              <ChartLegend
                color="bg-teal-600"
                label="Available"
                value={totalUnits - reservedUnits}
              />
              <ChartLegend color="bg-sky-400" label="Inbound" value={inboundUnits} />
              <ChartLegend color="bg-amber-400" label="Reserved" value={reservedUnits} />
              <div className="mt-5 rounded-lg bg-slate-50 p-3 text-xs leading-5 text-slate-500">
                Inventory is shown as demo data across internal and 3PL locations.
              </div>
            </div>
          </div>
        </section>
        <section className="surface">
          <SectionHeading subtitle="Last 30 days by channel" title="Sales mix" />
          <div className="space-y-4 px-5 pb-5">
            {[
              ['Website', 62, 'bg-teal-600'],
              ['Shopee', 23, 'bg-sky-500'],
              ['Instagram Shop', 15, 'bg-amber-400'],
            ].map(([label, value, color]) => (
              <div key={label}>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700">{label}</span>
                  <span className="tabular text-slate-500">{value}%</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                  <div className={`h-full rounded-full ${color}`} style={{ width: `${value}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.15fr_.85fr]">
        <section className="surface">
          <SectionHeading
            subtitle="Low availability and broken size runs"
            title="Exceptions requiring attention"
          />
          <div className="divide-y divide-slate-100">
            {lowStock.slice(0, 5).map((item) => (
              <div className="exception-row" key={item.id}>
                <span className="exception-icon">
                  <AlertTriangle size={16} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {item.product} · {item.color} / {item.size}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {item.available} available · {item.inbound} inbound · reorder at{' '}
                    {item.reorderPoint}
                  </p>
                </div>
                <Status value={item.available === 0 ? 'Broken size run' : 'Low stock'} />
                <button className="text-action" onClick={() => onDraftPO(item.sku)}>
                  Draft PO
                </button>
              </div>
            ))}
          </div>
        </section>
        <section className="surface">
          <SectionHeading
            subtitle="Orders arriving across all locations"
            title="Inbound shipments"
          />
          <div className="divide-y divide-slate-100 px-5">
            {data.purchaseOrders.slice(0, 4).map((po) => (
              <div className="flex items-center gap-4 py-4" key={po.id}>
                <span className="grid size-9 place-items-center rounded-lg bg-sky-50 text-sky-700">
                  <Truck size={16} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-900">{po.number}</p>
                  <p className="mt-1 truncate text-xs text-slate-500">
                    {po.supplier} · {formatDate(po.expectedAt)}
                  </p>
                </div>
                <Status value={po.status} />
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <DataList
          empty="No movements yet"
          rows={data.transactions.slice(0, 5).map((item) => ({
            title: `${item.sku} · ${human(item.type)}`,
            detail: `${item.location} · ${item.reference}`,
            end: `${item.quantity > 0 ? '+' : ''}${item.quantity}`,
          }))}
          subtitle="Latest inventory-changing events"
          title="Recent stock movements"
        />
        <DataList
          empty="No demo sync activity"
          rows={data.integrations.slice(0, 5).map((integration) => ({
            title: integration.name,
            detail: integration.result,
            node: <Status value={integration.status} />,
          }))}
          subtitle="Prototype connection states only"
          title="Integration status"
        />
      </div>
    </div>
  )
}

function RoleDashboard({
  data,
  inboundUnits,
  lowStock,
  reservedUnits,
  role,
  totalUnits,
  wipUnits,
}: {
  data: OperationsData
  inboundUnits: number
  lowStock: OperationsData['variants']
  reservedUnits: number
  role: string
  totalUnits: number
  wipUnits: number
}) {
  const openPurchaseOrders = data.purchaseOrders.filter(
    (po) => !['received', 'rejected'].includes(po.status),
  )
  const salesUnits = data.sales.reduce((sum, sale) => sum + sale.itemCount, 0)
  const salesValue = data.sales.reduce((sum, sale) => sum + sale.total, 0)

  if (role === 'procurement') {
    return (
      <div className="space-y-6">
        <section aria-label="Procurement summary" className="kpi-band">
          <Metric
            label="Open purchase orders"
            value={openPurchaseOrders.length}
            detail={`${inboundUnits} units inbound`}
          />
          <Metric
            label="Suppliers"
            value={data.suppliers.length}
            detail="Active sourcing partners"
          />
          <Metric
            label="Awaiting receiving"
            value={openPurchaseOrders.filter((po) => po.status.includes('sent')).length}
            detail={`${data.receipts.length} receipts logged`}
          />
          <Metric
            alert={lowStock.length > 0}
            label="Replenishment risks"
            value={lowStock.length}
            detail="Low-stock variants"
          />
        </section>
        <div className="grid gap-6 lg:grid-cols-2">
          <DataList
            empty="No inbound orders"
            rows={openPurchaseOrders.slice(0, 6).map((po) => ({
              title: `${po.number} · ${po.supplier}`,
              detail: `${po.items.reduce((sum, line) => sum + line.outstanding, 0)} units outstanding · expected ${formatDate(po.expectedAt)}`,
              node: <Status value={po.status} />,
            }))}
            subtitle="Supplier commitments and expected arrivals"
            title="Inbound purchase orders"
          />
          <DataList
            empty="No supplier records"
            rows={data.suppliers.slice(0, 6).map((supplier) => ({
              title: supplier.name,
              detail: `${supplier.leadTime}-day lead time · MOQ ${supplier.moq}`,
              end: `${data.purchaseOrders.filter((po) => po.supplier === supplier.name && po.status !== 'received').length} open`,
            }))}
            subtitle="Lead time, MOQ, and open-order exposure"
            title="Supplier watchlist"
          />
        </div>
      </div>
    )
  }

  if (role === 'inventory') {
    return (
      <div className="space-y-6">
        <section aria-label="Inventory summary" className="kpi-band">
          <Metric label="Units on hand" value={totalUnits} detail={`${reservedUnits} reserved`} />
          <Metric
            alert={lowStock.length > 0}
            label="Low-stock variants"
            value={lowStock.length}
            detail="Requires count or replenishment"
          />
          <Metric
            label="Warehouse locations"
            value={data.locations.length}
            detail={`${inboundUnits} units inbound`}
          />
          <Metric label="WIP to receive" value={wipUnits} detail="Production pipeline" />
        </section>
        <div className="grid gap-6 lg:grid-cols-2">
          <DataList
            empty="No stock exceptions"
            rows={lowStock.slice(0, 6).map((variant) => ({
              title: `${variant.product} · ${variant.color} / ${variant.size}`,
              detail: `${variant.sku} · reorder at ${variant.reorderPoint}`,
              end: `${variant.available} available`,
            }))}
            subtitle="Prioritize counts, transfers, and receiving"
            title="Stock exceptions"
          />
          <DataList
            empty="No movements yet"
            rows={data.transactions.slice(0, 6).map((transaction) => ({
              title: `${transaction.sku} · ${human(transaction.type)}`,
              detail: `${transaction.location} · ${transaction.reference}`,
              end: `${transaction.quantity > 0 ? '+' : ''}${transaction.quantity}`,
            }))}
            subtitle="Latest audited inventory changes"
            title="Movement activity"
          />
        </div>
      </div>
    )
  }

  if (role === 'sales') {
    return (
      <div className="space-y-6">
        <section aria-label="Sales summary" className="kpi-band">
          <Metric label="30-day sales" value={salesUnits} detail={`${money(salesValue)} gross`} />
          <Metric label="Sales orders" value={data.sales.length} detail="Across active channels" />
          <Metric
            label="Available units"
            value={Math.max(0, totalUnits - reservedUnits)}
            detail="Visible for customer commitments"
          />
          <Metric
            alert={lowStock.length > 0}
            label="Availability risks"
            value={lowStock.length}
            detail="Variants at or below reorder"
          />
        </section>
        <div className="grid gap-6 lg:grid-cols-2">
          <DataList
            empty="No sales orders"
            rows={data.sales.slice(0, 6).map((sale) => ({
              title: `${sale.reference} · ${sale.channel}`,
              detail: `${sale.itemCount} items · ${formatDate(sale.date)}`,
              node: <Status value={sale.status} />,
            }))}
            subtitle="Current channel orders and fulfillment status"
            title="Recent sales"
          />
          <DataList
            empty="No availability risks"
            rows={lowStock.slice(0, 6).map((variant) => ({
              title: `${variant.product} · ${variant.color} / ${variant.size}`,
              detail: `${variant.inbound} inbound · ${variant.reserved} reserved`,
              end: `${variant.available} available`,
            }))}
            subtitle="Read-only stock visibility for customer service"
            title="Sell-through risks"
          />
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <section aria-label="Executive summary" className="kpi-band">
        <Metric label="30-day sales" value={salesUnits} detail={`${money(salesValue)} gross`} />
        <Metric label="Units on hand" value={totalUnits} detail={`${reservedUnits} reserved`} />
        <Metric label="WIP units" value={wipUnits} detail="Production exposure" />
        <Metric
          label="Open purchase orders"
          value={openPurchaseOrders.length}
          detail={`${inboundUnits} inbound`}
        />
        <Metric
          alert={lowStock.length > 0}
          label="Operational risks"
          value={lowStock.length}
          detail="Low-stock variants"
        />
      </section>
      <section className="surface">
        <SectionHeading
          subtitle="Read-only availability direction across active locations"
          title="Inventory trend"
        />
        <div className="px-5 pb-5">
          <SimpleChart />
        </div>
      </section>
      <div className="grid gap-6 lg:grid-cols-2">
        <DataList
          empty="No operational risks"
          rows={lowStock.slice(0, 5).map((variant) => ({
            title: `${variant.product} · ${variant.color} / ${variant.size}`,
            detail: `${variant.sku} · ${variant.inbound} inbound`,
            end: `${variant.available} available`,
          }))}
          subtitle="Cross-functional items requiring leadership attention"
          title="Business risks"
        />
        <DataList
          empty="No integration activity"
          rows={data.integrations.slice(0, 5).map((integration) => ({
            title: integration.name,
            detail: integration.result,
            node: <Status value={integration.status} />,
          }))}
          subtitle="Read-only operational and connection health"
          title="System pulse"
        />
      </div>
    </div>
  )
}
