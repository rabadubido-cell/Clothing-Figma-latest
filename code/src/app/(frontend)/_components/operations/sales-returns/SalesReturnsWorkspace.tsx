'use client'

import { useState } from 'react'
import { useWorkspace } from '../shared/WorkspaceContext'
import { WorkspaceHeading } from '../shared/WorkspaceHeading'
import { ReturnModal } from './ReturnModal'
import { SalesReturnsView } from './SalesReturnsView'

export function SalesReturnsWorkspace() {
  const { data, readOnly, showNotice } = useWorkspace()
  const [reference, setReference] = useState<string | null>(null)
  return (
    <>
      <WorkspaceHeading />
      <SalesReturnsView data={data} onReturn={setReference} onNotice={showNotice} readOnly={readOnly} />
      {reference !== null && <ReturnModal reference={reference} onClose={() => setReference(null)} onComplete={showNotice} />}
    </>
  )
}
