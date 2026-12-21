import { SalesReturnsWorkspace } from '../../_components/operations/sales-returns/SalesReturnsWorkspace'
import { WorkspaceRoute } from '../_shared/WorkspaceRoute'

export default function SalesReturnsPage() {
  return (
    <WorkspaceRoute section="sales-returns">
      <SalesReturnsWorkspace />
    </WorkspaceRoute>
  )
}
