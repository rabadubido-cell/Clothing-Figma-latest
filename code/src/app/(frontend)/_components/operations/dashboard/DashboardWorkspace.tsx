'use client'

import { useWorkspace } from '../shared/WorkspaceContext'
import { WorkspaceHeading } from '../shared/WorkspaceHeading'
import { useSuggestedPO } from '../purchase-orders/SuggestedPOModal'
import { Dashboard } from './Dashboard'

export function DashboardWorkspace() {
  const { data, role } = useWorkspace()
  const suggestion = useSuggestedPO()
  const lowStock = data.variants.filter((item) => item.available <= item.reorderPoint)
  const totalUnits = data.locationInventory.reduce((sum, item) => sum + item.onHand, 0)
  const reservedUnits = data.locationInventory.reduce((sum, item) => sum + item.reserved, 0)
  const inboundUnits = data.locationInventory.reduce((sum, item) => sum + item.inbound, 0)
  const wipUnits = data.workOrders
    .filter((item) => item.stage !== 'received')
    .reduce((sum, item) => sum + item.quantity, 0)
  return (
    <>
      <WorkspaceHeading />
      <Dashboard data={data} inboundUnits={inboundUnits} lowStock={lowStock} reservedUnits={reservedUnits} totalUnits={totalUnits} wipUnits={wipUnits} onDraftPO={suggestion.open} role={role} />
      {suggestion.dialog}
    </>
  )
}
