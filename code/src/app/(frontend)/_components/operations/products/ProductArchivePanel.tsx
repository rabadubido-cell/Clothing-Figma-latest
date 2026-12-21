import { useState } from 'react'
import { Trash2, Archive } from 'lucide-react'
import { type OperationsData } from '@/backend/operations/data'
import { useInventoryOperation } from '../inventory/useInventoryOperation'
import { DeleteArchivedProductModal } from './DeleteArchivedProductModal'

export function ProductArchivePanel({ data, onClose, onComplete, role }: { data: OperationsData; onClose?: () => void; onComplete: (message: string) => void; role: string }) {
  const { complete, error, pending } = useInventoryOperation({ onClose, onComplete })
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null)
  const archived = data.products.filter((product) => product.status === 'Archived')
  const deleteTarget = archived.find((product) => product.id === deleteTargetId)
  return archived.length ? (
    <div className="space-y-3">
      {archived.map((product) => (
        <div
          className="flex flex-col gap-3 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center"
          key={product.id}
        >
          <div className="min-w-0 flex-1">
            <strong className="block truncate text-sm text-slate-900">{product.name}</strong>
            <span className="mt-1 block text-xs text-slate-500">{product.styleCode}</span>
          </div>
          {role === 'administrator' && (
            <button
              aria-haspopup="dialog"
              className="secondary-button text-red-700"
              disabled={pending}
              onClick={() => setDeleteTargetId(product.id)}
              type="button"
            >
              <Trash2 size={15} /> Delete permanently
            </button>
          )}
        </div>
      ))}
      {error && <p className="form-error">{error}</p>}
      {role === 'administrator' && deleteTarget && (
        <DeleteArchivedProductModal
          productName={deleteTarget.name}
          onClose={() => setDeleteTargetId(null)}
          onConfirm={() => {
            setDeleteTargetId(null)
            void complete(
              { action: 'delete-archived-product', productId: deleteTarget.id },
              () => `${deleteTarget.name} was permanently deleted.`,
            )
          }}
        />
      )}
    </div>
  ) : (
    <div className="empty-state">
      <Archive size={24} />
      <p className="mt-3 font-semibold text-slate-900">Archive is empty</p>
      <p className="mt-1 text-sm text-slate-500">Archived products will appear here.</p>
    </div>
  )
}
