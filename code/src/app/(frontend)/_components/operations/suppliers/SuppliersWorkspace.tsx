'use client'

import { useWorkspace } from '../shared/WorkspaceContext'
import { WorkspaceHeading } from '../shared/WorkspaceHeading'
import { SuppliersView } from './SuppliersView'

export function SuppliersWorkspace() {
  const { data } = useWorkspace()
  return (
    <>
      <WorkspaceHeading />
      <SuppliersView data={data} />
    </>
  )
}
