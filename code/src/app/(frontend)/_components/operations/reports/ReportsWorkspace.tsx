'use client'

import { useWorkspace } from '../shared/WorkspaceContext'
import { WorkspaceHeading } from '../shared/WorkspaceHeading'
import { ReportsView } from './ReportsView'

export function ReportsWorkspace() {
  const { data, showNotice, role } = useWorkspace()
  return (
    <>
      <WorkspaceHeading />
      <ReportsView data={data} onNotice={showNotice} role={role} />
    </>
  )
}
