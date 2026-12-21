import { SelectField, TextField } from '../shared/FormFields'
import { DemoFormModal, type DemoFormProps } from '../shared/DemoFormModal'

export function AddStaffModal(props: DemoFormProps) {
  return (
    <DemoFormModal
      {...props}
      title={'Add staff user'}
      subtitle={'Role and location access are applied together'}
      success={'Staff user added in the demo workflow.'}
    >
      <TextField defaultValue="Jordan Lee" label="Full name" />
      <TextField defaultValue="jordan@threadline.demo" label="Work email" />
      <SelectField
        label="Role"
        options={[
          'Inventory Staff',
          'Sales Staff',
          'Procurement Staff',
          'Manager / Owner',
          'Production / Warehouse Staff',
        ]}
      />
      <SelectField
        label="Location access"
        options={['Manila Main Warehouse', 'Makati Production Studio', 'All locations']}
      />
    </DemoFormModal>
  )
}
