'use client'

import { useState } from 'react'
import { Plus } from 'lucide-react'
import { useWorkspace } from '../shared/WorkspaceContext'
import { WorkspaceHeading } from '../shared/WorkspaceHeading'
import { TransferModal } from './TransferModal'
import { WarehousesView } from './WarehousesView'

export function WarehousesWorkspace() {
  const { data, readOnly, showNotice } = useWorkspace()
  const [transferOpen, setTransferOpen] = useState(false)
  const openTransfer = () => setTransferOpen(true)
  return (
    <>
      <WorkspaceHeading action={!readOnly && (
        <button className="primary-button" onClick={openTransfer}>
          <Plus aria-hidden="true" size={16} /> Create transfer
        </button>
      )} />
      <WarehousesView data={data} onTransfer={openTransfer} readOnly={readOnly} />
      {transferOpen && <TransferModal data={data} onClose={() => setTransferOpen(false)} onComplete={showNotice} />}
    </>
  )
}
