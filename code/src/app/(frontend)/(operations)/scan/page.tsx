import { ScannerWorkspace } from '../../_components/operations/scan/ScannerWorkspace'
import { WorkspaceRoute } from '../_shared/WorkspaceRoute'

export default function ScannerPage() {
  return (
    <WorkspaceRoute section="scan">
      <ScannerWorkspace />
    </WorkspaceRoute>
  )
}
