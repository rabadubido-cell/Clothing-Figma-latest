import { IntegrationsWorkspace } from '../../_components/operations/integrations/IntegrationsWorkspace'
import { WorkspaceRoute } from '../_shared/WorkspaceRoute'

export default function IntegrationsPage() {
  return (
    <WorkspaceRoute section="integrations">
      <IntegrationsWorkspace />
    </WorkspaceRoute>
  )
}
