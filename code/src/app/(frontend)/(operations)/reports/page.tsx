import { ReportsWorkspace } from '../../_components/operations/reports/ReportsWorkspace'
import { WorkspaceRoute } from '../_shared/WorkspaceRoute'

export default function ReportsPage() {
  return (
    <WorkspaceRoute section="reports">
      <ReportsWorkspace />
    </WorkspaceRoute>
  )
}
