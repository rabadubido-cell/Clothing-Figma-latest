import { InventoryWorkspace } from '../../_components/operations/inventory/InventoryWorkspace'
import { WorkspaceRoute } from '../_shared/WorkspaceRoute'

export default function InventoryPage() {
  return (
    <WorkspaceRoute section="inventory">
      <InventoryWorkspace />
    </WorkspaceRoute>
  )
}
