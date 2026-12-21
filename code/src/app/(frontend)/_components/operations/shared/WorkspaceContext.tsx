import { createContext, useContext } from 'react'
import { type OperationsData } from '@/backend/operations/data'
import { type WorkspaceSection } from '@/lib/workspace-access'

type WorkspaceState = {
  data: OperationsData
  location: string
  notice: string
  query: string
  readOnly: boolean
  role: string
  section: WorkspaceSection
  showNotice: (message: string) => void
}

export const WorkspaceContext = createContext<WorkspaceState | null>(null)

export function useWorkspace() {
  const state = useContext(WorkspaceContext)
  if (!state) throw new Error('Workspace components must render inside the operations shell.')
  return state
}
