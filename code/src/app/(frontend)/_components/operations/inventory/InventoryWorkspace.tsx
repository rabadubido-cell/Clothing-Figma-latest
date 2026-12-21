'use client'

import { useState } from 'react'
import { useWorkspace } from '../shared/WorkspaceContext'
import { WorkspaceHeading } from '../shared/WorkspaceHeading'
import { CycleCountModal } from './CycleCountModal'
import { StockAdjustmentModal } from './StockAdjustmentModal'
import { QrStockInModal } from './QrStockInModal'
import { InventoryView } from './InventoryView'

export function InventoryWorkspace() {
  const { data, location, role, readOnly, showNotice } = useWorkspace()
  const [action, setAction] = useState<'cycle' | 'adjustment' | 'qr-stock-in' | null>(null)
  const close = () => setAction(null)
  return (
    <>
      <WorkspaceHeading />
      <InventoryView data={data} location={location} role={role} readOnly={readOnly} onForm={setAction} onQrStockIn={() => setAction('qr-stock-in')} />
      {action === 'cycle' && <CycleCountModal onClose={close} onComplete={showNotice} />}
      {action === 'adjustment' && <StockAdjustmentModal onClose={close} onComplete={showNotice} />}
      {action === 'qr-stock-in' && <QrStockInModal onClose={close} />}
    </>
  )
}
