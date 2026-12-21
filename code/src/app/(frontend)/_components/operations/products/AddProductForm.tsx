import { LoaderCircle, Plus } from 'lucide-react'
import { type OperationsData } from '@/backend/operations/data'
import { CatalogField, CatalogSelect } from './CatalogFields'
import { useCatalogOperation } from './useCatalogOperation'

export function AddProductForm({ data, onClose, onComplete }: {
  data: OperationsData
  onClose: () => void
  onComplete: (message: string) => void
}) {
  const { error, pending, save } = useCatalogOperation({ onClose, onComplete })
  if (!data.categories.length) {
    return (
      <div className="empty-state">
        <p className="font-semibold text-slate-900">Add a category first</p>
        <p className="mt-1 max-w-sm text-sm leading-6 text-slate-500">
          Products require an existing category. Create one in Payload Admin, then return here.
        </p>
      </div>
    )
  }

  function submit(formData: FormData) {
    return save({
      action: 'create-product',
      categoryId: formData.get('categoryId'),
      description: formData.get('description'),
      name: formData.get('name'),
      season: formData.get('season'),
      styleCode: formData.get('styleCode'),
      supplierId: formData.get('supplierId'),
    }, (result) => `${result?.name ?? 'Product'} was added.`)
  }

  return (
    <form action={submit} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <CatalogField label="Product name" name="name" placeholder="Everyday Ribbed Tee" required />
        <CatalogField label="Style code" name="styleCode" placeholder="ERT-CORE" required />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <CatalogSelect
          label="Category"
          name="categoryId"
          options={data.categories.map((category) => ({
            label: category.name,
            value: category.id,
          }))}
        />
        <CatalogSelect
          label="Season"
          name="season"
          options={['Core', 'Spring / Summer', 'Fall / Winter', 'Holiday'].map((value) => ({
            label: value,
            value,
          }))}
        />
      </div>
      <CatalogSelect
        includeBlank="No primary supplier"
        label="Primary supplier"
        name="supplierId"
        options={data.suppliers.map((supplier) => ({
          label: supplier.name,
          value: supplier.id,
        }))}
      />
      <label>
        <span className="form-label">Description</span>
        <textarea
          className="field min-h-28 py-3"
          name="description"
          placeholder="Fabric, fit, and product notes"
        />
      </label>
      <div className="rounded-xl bg-slate-50 p-4 text-sm leading-6 text-slate-600">
        After saving the product, select its card and use <strong>Add variant</strong> to create
        each size and color SKU.
      </div>
      {error && <p className="form-error">{error}</p>}
      <div className="drawer-actions">
        <button className="secondary-button" onClick={onClose} type="button">Cancel</button>
        <button className="primary-button" disabled={pending} type="submit">
          {pending ? <LoaderCircle className="animate-spin" size={16} /> : <Plus size={16} />}
          Add product
        </button>
      </div>
    </form>
  )
}
