import { PlanningWorkspace } from '../../_components/operations/planning/PlanningWorkspace'
import { WorkspaceRoute } from '../_shared/WorkspaceRoute'

export default function PlanningPage() {
  return (
    <WorkspaceRoute section="planning">
      <PlanningWorkspace />
    </WorkspaceRoute>
  )
}
