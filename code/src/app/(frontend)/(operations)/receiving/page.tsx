import { ReceivingWorkspace } from '../../_components/operations/receiving/ReceivingWorkspace'
import { WorkspaceRoute } from '../_shared/WorkspaceRoute'

export default function ReceivingPage() {
  return (
    <WorkspaceRoute section="receiving">
      <ReceivingWorkspace />
    </WorkspaceRoute>
  )
}
