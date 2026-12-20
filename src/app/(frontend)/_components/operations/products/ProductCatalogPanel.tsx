'use client'

import { Check, LoaderCircle, PackagePlus, Plus, X } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import type { OperationsData } from '@/backend/operations/data'
import { categoryPreset } from '@/domain/catalog/category-presets'
import { type SizeSystem } from '@/domain/catalog/sizing'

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
  const [supplierCategoryId, setSupplierCategoryId] = useState(data.categories[0]?.id ?? '')
  const product = data.products.find((item) => item.id === productId)
  const supplier = data.suppliers.find((item) => item.id === supplierId)
  const editing = mode === 'edit-product'
  const creatingSupplierProduct = mode === 'supplier-product'
  const selectedCategory = product
    ? data.categories.find((category) => category.name === product.category)
    : data.categories.find((category) => category.id === supplierCategoryId)

  const productVariants = data.variants.filter((variant) => variant.productId === productId)
  const [sizes, setSizes] = useState<string[]>(() => [
    ...new Set(productVariants.map((variant) => variant.size)),
  ])
  const [colors, setColors] = useState<string[]>(() => [
    ...new Set(
      productVariants
        .map((variant) => variant.color)
        .filter((color) => color && color.toLowerCase() !== 'standard'),
    ),
  ])
  const [colorEnabled, setColorEnabled] = useState(
    () =>
      new Set(
        productVariants
          .map((variant) => variant.color)
          .filter((color) => color && color.toLowerCase() !== 'standard'),
      ).size > 0,
  )
  const [newSize, setNewSize] = useState('')
  const [newColor, setNewColor] = useState('')
  const [bulkPrice, setBulkPrice] = useState('')
  const [bulkCost, setBulkCost] = useState('')
  const preset = categoryPreset(selectedCategory?.name)
  const sizeSystemFor = (size: string): SizeSystem =>
    (data.sizeOptions.find((option) => option.name.toLowerCase() === size.toLowerCase())
      ?.system as SizeSystem | undefined) ??
    preset?.sizeSystem ??
    'apparel_alpha'
  const existingByKey = new Map(
    productVariants.map((variant) => [`${variant.size}__${variant.color}`, variant]),
  )
  const matrixRows = sizes.flatMap((size) =>
    (colorEnabled ? (colors.length ? colors : ['Standard']) : ['Standard']).map((color) => ({
      key: `${size}__${color}`,
      size,
      color,
    })),
  )
  const variantCount = matrixRows.length
  function applyCategoryPreset(categoryId: string) {
    setSupplierCategoryId(categoryId)
    if (editing) return
    const category = data.categories.find((entry) => entry.id === categoryId)
    const next = categoryPreset(category?.name)
    if (next) {
      setSizes(next.sizes)
      setColorEnabled(next.colorAxisDefault)
      if (!next.colorAxisDefault) setColors([])
    }
  }

  async function submit(formData: FormData) {
    if (pending) return
    setPending(true)
    setError('')
    try {
      const matrixVariants = matrixRows.map((row) => ({
        size: row.size,
        sizeSystem: sizeSystemFor(row.size),
        color: row.color,
        price: Number(formData.get(`variant-${row.key}-price`) ?? 0),
        cost: Number(formData.get(`variant-${row.key}-cost`) ?? 0),
        openingStock: Number(formData.get(`variant-${row.key}-openingStock`) ?? 0),
        reorderPoint: Number(formData.get(`variant-${row.key}-reorderPoint`) ?? 0),
        safetyStock: Number(formData.get(`variant-${row.key}-safetyStock`) ?? 0),
      }))
      if (!matrixVariants.length) throw new Error('Add at least one size before saving.')

      if (creatingSupplierProduct) {
        const result = await runOperation({
          action: 'create-supplier-product',
          supplierId,
          categoryId: formData.get('categoryId'),
          description: formData.get('description'),
          audience: formData.get('audience'),
          name: formData.get('name'),
          variants: matrixVariants,
        })
        onComplete(
          `${result?.name ?? 'Product'} and ${matrixVariants.length} variant(s) created for ${supplier?.name ?? 'the supplier'}.`,
        )
        router.refresh()
        onClose()
        return
      }

      let targetProductId = productId
      if (mode === 'product') {
        const created = await runOperation({
          action: 'create-product',
          categoryId: formData.get('categoryId'),
          description: formData.get('description'),
          audience: formData.get('audience'),
          name: formData.get('name'),
        })
        targetProductId = created?.id
      } else if (editing) {
        await runOperation({
          action: 'update-product',
          categoryId: formData.get('categoryId'),
          description: formData.get('description'),
          audience: formData.get('audience'),
          name: formData.get('name'),
          productId,
        })
      }

      await runOperation({
        action: 'sync-product-variants',
        productId: targetProductId,
        variants: matrixVariants,
      })

      onComplete(
        editing
          ? `${formData.get('name') ?? 'Product'} was updated.`
          : mode === 'product'
            ? `${formData.get('name') ?? 'Product'} was added with ${matrixVariants.length} variant(s).`
            : `${matrixVariants.length} variant(s) saved for ${product?.name ?? 'product'}.`,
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
                  onChange={(event) => applyCategoryPreset(event.target.value)}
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
                onChange={applyCategoryPreset}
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

            <>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
            <strong className="block text-slate-950">Sizes &amp; colors</strong>
            <span className="mt-1 block">
              Sizes are suggested from the category. Remove or add any size or color - existing
              entries keep their stock and price.
            </span>
          </div>

          <div className="space-y-2">
            <span className="form-label">Sizes</span>
            <div className="flex flex-wrap gap-2">
              {sizes.map((size) => (
                <span
                  className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-sm"
                  key={size}
                >
                  {size}
                  <button
                    aria-label={`Remove size ${size}`}
                    onClick={() => setSizes((list) => list.filter((entry) => entry !== size))}
                    type="button"
                  >
                    <X size={12} />
                  </button>
                </span>
              ))}
              {!sizes.length && <span className="text-sm text-slate-500">No sizes yet.</span>}
            </div>
            <div className="flex gap-2">
              <input
                aria-label="Add size"
                className="field max-w-40"
                onChange={(event) => setNewSize(event.target.value)}
                placeholder="Add size (e.g. XS)"
                value={newSize}
              />
              <button
                className="secondary-button"
                onClick={() => {
                  const value = newSize.trim()
                  if (!value) return
                  setSizes((list) => (list.includes(value) ? list : [...list, value]))
                  setNewSize('')
                }}
                type="button"
              >
                Add
              </button>
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
            <input
              checked={colorEnabled}
              onChange={(event) => setColorEnabled(event.target.checked)}
              type="checkbox"
            />
            Color variations (multi-color)
          </label>

          {colorEnabled && (
            <div className="space-y-2">
              <span className="form-label">Colors</span>
              <div className="flex flex-wrap gap-2">
                {colors.map((color) => (
                  <span
                    className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-sm"
                    key={color}
                  >
                    {color}
                    <button
                      aria-label={`Remove color ${color}`}
                      onClick={() => setColors((list) => list.filter((entry) => entry !== color))}
                      type="button"
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
                {!colors.length && (
                  <span className="text-sm text-slate-500">Add a color to build the matrix.</span>
                )}
              </div>
              <div className="flex gap-2">
                <input
                  aria-label="Add color"
                  className="field max-w-40"
                  onChange={(event) => setNewColor(event.target.value)}
                  placeholder="Add color (e.g. Black)"
                  value={newColor}
                />
                <button
                  className="secondary-button"
                  onClick={() => {
                    const value = newColor.trim()
                    if (!value) return
                    setColors((list) => (list.includes(value) ? list : [...list, value]))
                    setNewColor('')
                  }}
                  type="button"
                >
                  Add
                </button>
              </div>
            </div>
          )}

          {matrixRows.length ? (
            <>
              <div className="flex flex-wrap items-end gap-3">
                <label>
                  <span className="form-label">Apply price to all</span>
                  <input
                    className="field max-w-28"
                    onChange={(event) => setBulkPrice(event.target.value)}
                    step="0.01"
                    type="number"
                    value={bulkPrice}
                  />
                </label>
                <label>
                  <span className="form-label">Apply cost to all</span>
                  <input
                    className="field max-w-28"
                    onChange={(event) => setBulkCost(event.target.value)}
                    step="0.01"
                    type="number"
                    value={bulkCost}
                  />
                </label>
              </div>
              <div className="table-wrap max-h-[50vh] overflow-y-auto">
                <table>
                  <thead>
                    <tr>
                      <th>Size</th>
                      <th>Color</th>
                      <th>Price</th>
                      <th>Cost</th>
                      <th>Opening</th>
                      <th>Reorder</th>
                      <th>Safety</th>
                    </tr>
                  </thead>
                  <tbody>
                    {matrixRows.map((row) => {
                      const existing = existingByKey.get(row.key)
                      return (
                        <tr key={row.key}>
                          <td>{row.size}</td>
                          <td>{row.color}</td>
                          <td>
                            <input
                              aria-label={`Price ${row.size} ${row.color}`}
                              className="field max-w-24"
                              defaultValue={existing?.price ?? 0}
                              key={`price-${bulkPrice}`}
                              name={`variant-${row.key}-price`}
                              step="0.01"
                              type="number"
                            />
                          </td>
                          <td>
                            <input
                              aria-label={`Cost ${row.size} ${row.color}`}
                              className="field max-w-24"
                              defaultValue={existing?.cost ?? 0}
                              key={`cost-${bulkCost}`}
                              name={`variant-${row.key}-cost`}
                              step="0.01"
                              type="number"
                            />
                          </td>
                          <td>
                            {existing ? (
                              <span className="text-sm text-slate-500">{existing.stock} on hand</span>
                            ) : (
                              <input
                                aria-label={`Opening stock ${row.size} ${row.color}`}
                                className="field max-w-24"
                                defaultValue={0}
                                min={0}
                                name={`variant-${row.key}-openingStock`}
                                type="number"
                              />
                            )}
                          </td>
                          <td>
                            <input
                              aria-label={`Reorder point ${row.size} ${row.color}`}
                              className="field max-w-24"
                              defaultValue={existing?.reorderPoint ?? 5}
                              name={`variant-${row.key}-reorderPoint`}
                              type="number"
                            />
                          </td>
                          <td>
                            <input
                              aria-label={`Safety stock ${row.size} ${row.color}`}
                              className="field max-w-24"
                              defaultValue={existing?.safetyStock ?? 3}
                              name={`variant-${row.key}-safetyStock`}
                              type="number"
                            />
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <p className="text-sm text-slate-500">Add at least one size to generate variants.</p>
          )}
      </>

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
                ? `Create product with ${variantCount} variant${variantCount === 1 ? '' : 's'}`
                : mode === 'product'
                  ? `Add product${variantCount ? ` (${variantCount} variant${variantCount === 1 ? '' : 's'})` : ''}`
                  : `Add ${variantCount} variant${variantCount === 1 ? '' : 's'}`}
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
  onChange,
}: {
  defaultValue?: string
  includeBlank?: string
  label: string
  name: string
  options: Array<{ label: string; value: string }>
  required?: boolean
  onChange?: (value: string) => void
}) {
  return (
    <label>
      <span className="form-label">{label}</span>
      <select
        className="field"
        defaultValue={defaultValue}
        name={name}
        onChange={onChange ? (event) => onChange(event.target.value) : undefined}
        required={required}
      >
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
