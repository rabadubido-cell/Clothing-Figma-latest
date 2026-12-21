import { SuppliersWorkspace } from '../../_components/operations/suppliers/SuppliersWorkspace'
import { WorkspaceRoute } from '../_shared/WorkspaceRoute'

export default function SuppliersPage() {
  return (
    <WorkspaceRoute section="suppliers">
      <SuppliersWorkspace />
    </WorkspaceRoute>
  )
}
