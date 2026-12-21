import { SelectField, TextField } from '../shared/FormFields'
import { DemoFormModal, type DemoFormProps } from '../shared/DemoFormModal'

export function AddMaterialModal(props: DemoFormProps) {
  return (
    <DemoFormModal
      {...props}
      title={'Add raw material'}
      subtitle={'Fabric, trim, packaging, or other supply'}
      success={'Raw material added to the demo inventory.'}
    >
      <div className="grid grid-cols-2 gap-4">
        <TextField defaultValue="FAB-LIN-180-NAT" label="Material code" />
        <SelectField label="Type" options={['Fabric', 'Trim', 'Packaging', 'Other']} />
      </div>
      <TextField defaultValue="180gsm Linen Blend — Natural" label="Material name" />
      <div className="grid grid-cols-2 gap-4">
        <SelectField label="Unit" options={['Meter', 'Yard', 'Piece', 'Roll']} />
        <TextField defaultValue="120" label="Opening quantity" />
      </div>
    </DemoFormModal>
  )
}
