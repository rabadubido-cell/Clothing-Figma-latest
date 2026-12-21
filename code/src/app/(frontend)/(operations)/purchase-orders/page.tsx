import { PurchaseOrdersWorkspace } from '../../_components/operations/purchase-orders/PurchaseOrdersWorkspace'
import { WorkspaceRoute } from '../_shared/WorkspaceRoute'

export default function PurchaseOrdersPage() {
  return (
    <WorkspaceRoute section="purchase-orders">
      <PurchaseOrdersWorkspace />
    </WorkspaceRoute>
  )
}
