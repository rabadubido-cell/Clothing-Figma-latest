import { DashboardWorkspace } from '../../_components/operations/dashboard/DashboardWorkspace'
import { WorkspaceRoute } from '../_shared/WorkspaceRoute'

export default function DashboardPage() {
  return (
    <WorkspaceRoute section="dashboard">
      <DashboardWorkspace />
    </WorkspaceRoute>
  )
}
