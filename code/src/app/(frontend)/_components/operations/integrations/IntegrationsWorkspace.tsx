'use client'

import { useWorkspace } from '../shared/WorkspaceContext'
import { WorkspaceHeading } from '../shared/WorkspaceHeading'
import { IntegrationsView } from './IntegrationsView'

export function IntegrationsWorkspace() {
  const { data, showNotice, readOnly } = useWorkspace()
  return (
    <>
      <WorkspaceHeading />
      <IntegrationsView data={data} onNotice={showNotice} readOnly={readOnly} />
    </>
  )
}
