'use client'

import { useWorkspace } from '../shared/WorkspaceContext'
import { WorkspaceHeading } from '../shared/WorkspaceHeading'
import { ScannerView } from './ScannerView'

export function ScannerWorkspace() {
  const { data, showNotice, role } = useWorkspace()
  return (
    <>
      <WorkspaceHeading />
      <ScannerView data={data} onComplete={showNotice} role={role} />
    </>
  )
}
