import { Archive, LoaderCircle } from 'lucide-react'
import { type OperationsData } from '@/backend/operations/data'
import { useInventoryOperation } from '../inventory/useInventoryOperation'

export function ArchiveProductPanel({ data, onClose, onComplete, productId }: { data: OperationsData; onClose?: () => void; onComplete: (message: string) => void; productId: string }) {
  const { complete, error, pending } = useInventoryOperation({ onClose, onComplete })
  const product = data.products.find((item) => item.id === productId)
  return (
    <div>
      <div className="rounded-xl bg-amber-50 p-4 text-sm leading-6 text-amber-950">
        <Archive className="mb-3" size={21} />
        <strong className="block">Archive {product?.name}?</strong>
        <p className="mt-1 text-amber-800">
          It will leave the active catalog but keep variants and inventory history intact.
        </p>
      </div>
      {error && <p className="form-error">{error}</p>}
      <div className="drawer-actions">
        <button className="secondary-button" onClick={onClose} type="button">
          Cancel
        </button>
        <button
          className="primary-button"
          disabled={pending || !product}
          onClick={() =>
            complete(
              { action: 'archive-product', productId: product?.id },
              () => `${product?.name} moved to the archive.`,
            )
          }
          type="button"
        >
          {pending ? <LoaderCircle className="animate-spin" size={16} /> : <Archive size={16} />}
          Archive product
        </button>
      </div>
    </div>
  )
}
