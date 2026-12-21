'use client'

import { useWorkspace } from '../shared/WorkspaceContext'
import { WorkspaceHeading } from '../shared/WorkspaceHeading'
import { useSuggestedPO } from '../purchase-orders/SuggestedPOModal'
import { PlanningView } from './PlanningView'

export function PlanningWorkspace() {
  const { data, readOnly } = useWorkspace()
  const suggestion = useSuggestedPO()
  return (
    <>
      <WorkspaceHeading />
      <PlanningView data={data} onDraftPO={suggestion.open} readOnly={readOnly} />
      {suggestion.dialog}
    </>
  )
}
