import { PackagePlus, LoaderCircle } from 'lucide-react'
import { type OperationsData } from '@/backend/operations/data'
import { CatalogField } from './CatalogFields'
import { useCatalogOperation } from './useCatalogOperation'

export function AddVariantForm({ data, onClose, onComplete, productId }: {
  data: OperationsData
  onClose: () => void
  onComplete: (message: string) => void
  productId: string
}) {
  const { error, pending, save } = useCatalogOperation({ onClose, onComplete })
  const product = data.products.find((item) => item.id === productId)

  function submit(formData: FormData) {
    return save({
      action: 'create-variant',
      color: formData.get('color'),
      cost: Number(formData.get('cost')),
      openingStock: Number(formData.get('openingStock')),
      price: Number(formData.get('price')),
      productId,
      reorderPoint: Number(formData.get('reorderPoint')),
      safetyStock: Number(formData.get('safetyStock')),
      size: formData.get('size'),
      sku: formData.get('sku'),
    }, (result) => `${result?.sku ?? 'Variant'} was added with ${result?.openingStock ?? 0} opening units.`)
  }

  return (
    <form action={submit} className="space-y-5">
      <div className="rounded-xl bg-teal-50 p-4 text-sm text-teal-900">
        <strong className="block">{product?.name}</strong>
        <span className="mt-1 block text-teal-800">
          This size/color gets its own independent stock balance.
        </span>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <CatalogField label="Variant SKU" name="sku" placeholder="ERT-M-BLK" required />
        <CatalogField label="Size" name="size" placeholder="M" required />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <CatalogField label="Color" name="color" placeholder="Black" required />
        <CatalogField
          defaultValue="0"
          label="Opening stock"
          min="0"
          name="openingStock"
          required
          type="number"
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <CatalogField
          defaultValue="0"
          label="Price"
          min="0"
          name="price"
          required
          step="0.01"
          type="number"
        />
        <CatalogField
          defaultValue="0"
          label="Cost"
          min="0"
          name="cost"
          required
          step="0.01"
          type="number"
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <CatalogField
          defaultValue="5"
          label="Reorder point"
          min="0"
          name="reorderPoint"
          required
          type="number"
        />
        <CatalogField
          defaultValue="3"
          label="Safety stock"
          min="0"
          name="safetyStock"
          required
          type="number"
        />
      </div>
      {error && <p className="form-error">{error}</p>}
      <div className="drawer-actions">
        <button className="secondary-button" onClick={onClose} type="button">Cancel</button>
        <button className="primary-button" disabled={pending} type="submit">
          {pending ? <LoaderCircle className="animate-spin" size={16} /> : <PackagePlus size={16} />}
          Add variant
        </button>
      </div>
    </form>
  )
}
