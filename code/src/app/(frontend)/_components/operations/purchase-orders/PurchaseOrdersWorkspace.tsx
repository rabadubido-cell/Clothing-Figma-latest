'use client'

import { useState } from 'react'
import { type OperationsData } from '@/backend/operations/data'
import { useWorkspace } from '../shared/WorkspaceContext'
import { WorkspaceHeading } from '../shared/WorkspaceHeading'
import { LandedCostModal } from './LandedCostModal'
import { NewPurchaseOrderModal } from './NewPurchaseOrderModal'
import { PurchaseOrdersView } from './PurchaseOrdersView'

export function PurchaseOrdersWorkspace() {
  const { data, role, readOnly, showNotice } = useWorkspace()
  const [action, setAction] = useState<{ type: 'new' } | { type: 'landed'; po: OperationsData['purchaseOrders'][number] } | null>(null)
  const close = () => setAction(null)
  return (
    <>
      <WorkspaceHeading />
      <PurchaseOrdersView data={data} role={role} readOnly={readOnly} onNotice={showNotice} onNew={() => setAction({ type: 'new' })} onLandedCost={(po) => setAction({ type: 'landed', po })} />
      {action?.type === 'new' && <NewPurchaseOrderModal onClose={close} onComplete={showNotice} />}
      {action?.type === 'landed' && <LandedCostModal po={action.po} onClose={close} onComplete={showNotice} />}
    </>
  )
}
