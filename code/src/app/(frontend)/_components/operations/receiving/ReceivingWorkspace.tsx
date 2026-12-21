'use client'

import { useWorkspace } from '../shared/WorkspaceContext'
import { WorkspaceHeading } from '../shared/WorkspaceHeading'
import { ReceivingView } from './ReceivingView'

export function ReceivingWorkspace() {
  const { data, showNotice } = useWorkspace()
  return (
    <>
      <WorkspaceHeading />
      <ReceivingView data={data} onNotice={showNotice} />
    </>
  )
}
