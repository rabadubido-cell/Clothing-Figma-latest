'use client'

import { useState } from 'react'
import { useWorkspace } from '../shared/WorkspaceContext'
import { WorkspaceHeading } from '../shared/WorkspaceHeading'
import { AddMaterialModal } from './AddMaterialModal'
import { MaterialsProductionView } from './MaterialsProductionView'

export function MaterialsProductionWorkspace() {
  const { data, readOnly, showNotice } = useWorkspace()
  const [adding, setAdding] = useState(false)
  return (
    <>
      <WorkspaceHeading />
      <MaterialsProductionView data={data} readOnly={readOnly} onNotice={showNotice} onAddMaterial={() => setAdding(true)} />
      {adding && <AddMaterialModal onClose={() => setAdding(false)} onComplete={showNotice} />}
    </>
  )
}
