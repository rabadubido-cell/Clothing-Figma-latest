import { Plus } from 'lucide-react'
import { type OperationsData } from '@/backend/operations/data'
import { human, SectionHeading, Status, Table } from '../WorkspacePrimitives'
import { roleLabels } from '../shared/workspace-labels'

export function UsersView({ data, onAdd }: { data: OperationsData; onAdd: () => void }) {
  return (
    <section className="surface">
      <SectionHeading
        action={
          <button className="primary-button" onClick={onAdd}>
            <Plus size={15} /> Add user
          </button>
        }
        subtitle="Administrator-only staff profiles, roles, and location-level operational access"
        title="Users & role management"
      />
      <Table
        columns={['Staff member', 'Role', 'Location access', 'Status']}
        rows={data.users.map((user) => [
          <div key="user">
            <strong>{user.name}</strong>
            <small>{user.email}</small>
          </div>,
          roleLabels[user.role] ?? human(user.role),
          user.locations.length
            ? user.locations.join(', ')
            : user.role === 'administrator'
              ? 'All locations'
              : 'Not assigned',
          <Status key="status" value={user.status} />,
        ])}
      />
    </section>
  )
}
