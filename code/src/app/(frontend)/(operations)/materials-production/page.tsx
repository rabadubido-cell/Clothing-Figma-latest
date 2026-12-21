import { MaterialsProductionWorkspace } from '../../_components/operations/materials-production/MaterialsProductionWorkspace'
import { WorkspaceRoute } from '../_shared/WorkspaceRoute'

export default function MaterialsProductionPage() {
  return (
    <WorkspaceRoute section="materials-production">
      <MaterialsProductionWorkspace />
    </WorkspaceRoute>
  )
}
