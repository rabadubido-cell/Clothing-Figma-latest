import { WarehousesWorkspace } from '../../_components/operations/warehouses/WarehousesWorkspace'
import { WorkspaceRoute } from '../_shared/WorkspaceRoute'

export default function WarehousesPage() {
  return (
    <WorkspaceRoute section="warehouses">
      <WarehousesWorkspace />
    </WorkspaceRoute>
  )
}
