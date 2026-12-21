import { SettingsWorkspace } from '../../_components/operations/settings/SettingsWorkspace'
import { WorkspaceRoute } from '../_shared/WorkspaceRoute'

export default function SettingsPage() {
  return (
    <WorkspaceRoute section="settings">
      <SettingsWorkspace />
    </WorkspaceRoute>
  )
}
