'use client'

import { Check, LoaderCircle, PackagePlus, Plus } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'
import type { OperationsData } from '@/backend/operations/data'
import { sizeSystemLabel, sizeSystemsForCategory, type SizeSystem } from '@/domain/catalog/sizing'

type Props = {
  data: OperationsData
  mode: 'product' | 'edit-product' | 'variants' | 'supplier-product'
  onClose: () => void
  onComplete: (message: string) => void
  productId?: string
  supplierId?: string
}

async function runOperation(body: Record<string, unknown>) {
  const response = await fetch('/api/app/operations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const result = (await response.json()) as {
    error?: string
    result?: {
      id?: string
      name?: string
      sku?: string
      openingStock?: number
      variants?: Array<{ sku: string; openingStock: number }>
    }
  }
  if (!response.ok) throw new Error(result.error ?? 'Unable to save this catalog item.')
  return result.result
}

export function ProductCatalogPanel({
  data,
  mode,
  onClose,
  onComplete,
  productId,
  supplierId,
}: Props) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [variantRows, setVariantRows] = useState([{ id: 0 }])
  const [supplierCategoryId, setSupplierCategoryId] = useState(data.categories[0]?.id ?? '')
  const nextVariantId = useRef(1)
  const product = data.products.find((item) => item.id === productId)
  const supplier = data.suppliers.find((item) => item.id === supplierId)
  const editing = mode === 'edit-product'
  const creatingSupplierProduct = mode === 'supplier-product'
  const selectedCategory = product
    ? data.categories.find((category) => category.name === product.category)
    : data.categories.find((category) => category.id === supplierCategoryId)
  const availableSizeSystems = sizeSystemsForCategory(selectedCategory?.name ?? '')
  const sizeOptions = data.sizeOptions.filter((option) =>
    availableSizeSystems.includes(option.system as SizeSystem),
  )

  async function submit(formData: FormData) {
    if (pending) return
    setPending(true)
    setError('')
    try {
      const variants = variantRows.map(({ id }) => ({
        sizeOptionId: formData.get(`variant-${id}-sizeOptionId`),
        color: formData.get(`variant-${id}-color`),
        price: Number(formData.get(`variant-${id}-price`)),
        cost: Number(formData.get(`variant-${id}-cost`)),
        openingStock: Number(formData.get(`variant-${id}-openingStock`)),
        reorderPoint: Number(formData.get(`variant-${id}-reorderPoint`)),
        safetyStock: Number(formData.get(`variant-${id}-safetyStock`)),
      }))
      const result = creatingSupplierProduct
        ? await runOperation({
            action: 'create-supplier-product',
            supplierId,
            categoryId: formData.get('categoryId'),
            description: formData.get('description'),
            audience: formData.get('audience'),
            name: formData.get('name'),
            variants,
          })
        : mode === 'product' || editing
          ? await runOperation({
              action: editing ? 'update-product' : 'create-product',
              categoryId: formData.get('categoryId'),
              description: formData.get('description'),
              audience: formData.get('audience'),
              name: formData.get('name'),
              ...(editing ? { productId } : {}),
            })
          : await runOperation({
              action: 'create-product-variants',
              productId,
              variants,
            })

      onComplete(
        editing
          ? `${result?.name ?? 'Product'} was updated.`
          : creatingSupplierProduct
            ? `${result?.name ?? 'Product'} and ${result?.variants?.length ?? 0} variant(s) created for ${supplier?.name ?? 'the supplier'}.`
            : mode === 'product'
              ? `${result?.name ?? 'Product'} was added.`
              : `${result?.variants?.length ?? 0} variant(s) added to ${product?.name ?? 'product'}.`,
      )
      router.refresh()
      onClose()
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Unable to save this item.')
    } finally {
      setPending(false)
    }
  }

  async function submitCategory(formData: FormData) {
    if (pending) return
    setPending(true)
    setError('')
    try {
      const result = await runOperation({
        action: 'create-category',
        name: formData.get('name'),
      })
      onComplete(
        `${result?.name ?? 'Category'} was added. ${
          creatingSupplierProduct
            ? `Reopen Create product for ${supplier?.name ?? 'this supplier'} to continue.`
            : 'Add the first product now.'
        }`,
      )
      router.refresh()
      onClose()
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Unable to add this category.')
    } finally {
      setPending(false)
    }
  }

  if ((editing || mode === 'variants') && !product) {
    return (
      <p className="form-error" role="status">
        This product is no longer available. Close this panel and refresh the catalog.
      </p>
    )
  }

  if (creatingSupplierProduct && !supplier) {
    return (
      <p className="form-error" role="status">
        This supplier is no longer available. Close this panel and select a supplier again.
      </p>
    )
  }

  if ((mode === 'product' || creatingSupplierProduct) && !data.categories.length) {
    return (
      <form action={submitCategory} className="space-y-5">
        <div>
          <h3 className="text-base font-semibold text-slate-950">Set up the first category</h3>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            Every style needs a category. Add one here, then continue adding your first product.
          </p>
        </div>
        <Field label="Category name" name="name" placeholder="Tops" required />
        {error && <p className="form-error">{error}</p>}
        <div className="drawer-actions">
          <button className="secondary-button" onClick={onClose} type="button">
            Cancel
          </button>
          <button className="primary-button" disabled={pending} type="submit">
            {pending ? (
              <LoaderCircle aria-hidden="true" className="animate-spin" size={16} />
            ) : (
              <Plus aria-hidden="true" size={16} />
            )}
            {pending ? 'Adding category…' : 'Add category'}
          </button>
        </div>
      </form>
    )
  }

  return (
    <form action={submit} aria-busy={pending} className="space-y-5">
      {creatingSupplierProduct && (
        <div className="rounded-xl border border-teal-200 bg-teal-50 p-4 text-sm text-teal-950">
          <strong className="block">Supplier: {supplier?.name ?? 'Selected supplier'}</strong>
          <span className="mt-1 block">
            This product and its variants will belong exclusively to this supplier. Supplier unit
            cost starts from each variant’s cost and can be edited later.
          </span>
        </div>
      )}

      {mode === 'product' || editing || creatingSupplierProduct ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              defaultValue={product?.name}
              label="Product name"
              name="name"
              placeholder="Everyday Ribbed Tee"
              required
            />
            {creatingSupplierProduct ? (
              <label>
                <span className="form-label">Category</span>
                <select
                  className="field"
                  name="categoryId"
                  onChange={(event) => setSupplierCategoryId(event.target.value)}
                  required
                  value={supplierCategoryId}
                >
                  {data.categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <Select
                defaultValue={selectedCategory?.id ?? data.categories[0]?.id}
                includeBlank={editing && !selectedCategory ? 'Choose a category' : undefined}
                label="Category"
                name="categoryId"
                options={data.categories.map((category) => ({
                  label: category.name,
                  value: category.id,
                }))}
              />
            )}
          </div>
          <label>
            <span className="form-label">Audience</span>
            <select className="field" defaultValue={product?.audience ?? ''} name="audience">
              <option value="">Unassigned</option>
              <option value="women">Women</option>
              <option value="men">Men</option>
              <option value="unisex">Unisex</option>
            </select>
          </label>
          <label>
            <span className="form-label">Description</span>
            <textarea
              className="field min-h-28 py-3"
              defaultValue={product?.description ?? ''}
              name="description"
              placeholder="Fabric, fit, and product notes"
            />
          </label>
          <div className="catalog-form-note">
            {editing
              ? 'Product name, category, and description can change. Variants, variant photos, stock, and inventory history stay untouched.'
              : creatingSupplierProduct
                ? 'Audience and description are optional. Product details and all variant stock settings save together.'
                : 'Audience is optional. Add the product first, then enter size and color variants together.'}
          </div>
        </>
      ) : null}

      {(mode === 'variants' || creatingSupplierProduct) && (
        <>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
            <strong className="block text-slate-950">
              {creatingSupplierProduct ? 'Add the first variants' : product?.name}
            </strong>
            <span className="mt-1 block">
              Choose a size and color for each SKU. Add rows before saving to create them together.
            </span>
          </div>
          {!sizeOptions.length && (
            <p className="form-error" role="status">
              No size options are available for this product category.
            </p>
          )}
          {variantRows.map(({ id }, index) => (
            <fieldset className="space-y-4 border-b border-slate-200 pb-5" key={id}>
              <legend className="sr-only">Variant {index + 1}</legend>
              <div className="flex items-center justify-between gap-3">
                <span className="form-label">Variant {index + 1}</span>
                {variantRows.length > 1 && (
                  <button
                    className="text-sm font-medium text-slate-500 underline-offset-4 hover:text-slate-900 hover:underline"
                    disabled={pending}
                    onClick={() => setVariantRows((rows) => rows.filter((row) => row.id !== id))}
                    type="button"
                  >
                    Remove
                  </button>
                )}
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <label>
                  <span className="form-label">Size</span>
                  <select
                    className="field"
                    defaultValue=""
                    name={`variant-${id}-sizeOptionId`}
                    required
                  >
                    <option disabled value="">
                      Select a size
                    </option>
                    {sizeOptions.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.name} · {sizeSystemLabel(option.system as SizeSystem)}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span className="form-label">Color</span>
                  <input
                    className="field"
                    list={`catalog-colors-${id}`}
                    name={`variant-${id}-color`}
                    placeholder="Choose or enter a color"
                    required
                  />
                  <datalist id={`catalog-colors-${id}`}>
                    {data.colors.map((color) => (
                      <option key={color.id} value={color.name} />
                    ))}
                  </datalist>
                </label>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  defaultValue="0"
                  label="Opening stock"
                  min="0"
                  name={`variant-${id}-openingStock`}
                  required
                  type="number"
                />
                <Field
                  defaultValue="0"
                  label="Price"
                  min="0"
                  name={`variant-${id}-price`}
                  required
                  step="0.01"
                  type="number"
                />
                <Field
                  defaultValue="0"
                  label="Cost"
                  min="0"
                  name={`variant-${id}-cost`}
                  required
                  step="0.01"
                  type="number"
                />
                <Field
                  defaultValue="5"
                  label="Reorder point"
                  min="0"
                  name={`variant-${id}-reorderPoint`}
                  required
                  type="number"
                />
                <Field
                  defaultValue="3"
                  label="Safety stock"
                  min="0"
                  name={`variant-${id}-safetyStock`}
                  required
                  type="number"
                />
              </div>
            </fieldset>
          ))}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              className="secondary-button"
              disabled={pending || variantRows.length >= 20}
              onClick={() => {
                const id = nextVariantId.current++
                setVariantRows((rows) => [...rows, { id }])
              }}
              type="button"
            >
              <Plus aria-hidden="true" size={15} />
              Add another variant
            </button>
            <span className="text-xs text-slate-500">{variantRows.length} of 20 variants</span>
          </div>
        </>
      )}

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="drawer-actions">
        <button className="secondary-button" onClick={onClose} type="button">
          Cancel
        </button>
        <button className="primary-button" disabled={pending} type="submit">
          {pending ? (
            <LoaderCircle aria-hidden="true" className="animate-spin" size={16} />
          ) : editing ? (
            <Check aria-hidden="true" size={16} />
          ) : mode === 'product' ? (
            <Plus size={16} />
          ) : (
            <PackagePlus size={16} />
          )}
          {pending
            ? editing
              ? 'Saving details…'
              : creatingSupplierProduct
                ? 'Creating product and variants…'
                : 'Adding variants…'
            : editing
              ? 'Save changes'
              : creatingSupplierProduct
                ? `Create product with ${variantRows.length} variant${variantRows.length === 1 ? '' : 's'}`
                : mode === 'product'
                  ? 'Add product'
                  : `Add ${variantRows.length} variant${variantRows.length === 1 ? '' : 's'}`}
        </button>
      </div>
    </form>
  )
}

function Field({
  label,
  name,
  type = 'text',
  ...inputProps
}: {
  label: string
  name: string
  type?: string
} & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label>
      <span className="form-label">{label}</span>
      <input className="field" name={name} type={type} {...inputProps} />
    </label>
  )
}

function Select({
  defaultValue,
  includeBlank,
  label,
  name,
  options,
  required = true,
}: {
  defaultValue?: string
  includeBlank?: string
  label: string
  name: string
  options: Array<{ label: string; value: string }>
  required?: boolean
}) {
  return (
    <label>
      <span className="form-label">{label}</span>
      <select className="field" defaultValue={defaultValue} name={name} required={required}>
        {includeBlank && (
          <option disabled value="">
            {includeBlank}
          </option>
        )}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  )
}
