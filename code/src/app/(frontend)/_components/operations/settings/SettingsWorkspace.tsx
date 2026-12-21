'use client'

import { useState } from 'react'
import { useWorkspace } from '../shared/WorkspaceContext'
import { WorkspaceHeading } from '../shared/WorkspaceHeading'
import { AddStaffModal } from './AddStaffModal'
import { UsersView } from './UsersView'

export function SettingsWorkspace() {
  const { data, showNotice } = useWorkspace()
  const [adding, setAdding] = useState(false)
  return (
    <>
      <WorkspaceHeading />
      <UsersView data={data} onAdd={() => setAdding(true)} />
      {adding && <AddStaffModal onClose={() => setAdding(false)} onComplete={showNotice} />}
    </>
  )
}
