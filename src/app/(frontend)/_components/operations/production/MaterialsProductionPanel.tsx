'use client'

import { Plus, RefreshCw } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import type { OperationsData } from '@/backend/operations/data'
import { FormModal } from '../FormModal'

type Props = {
  data: OperationsData
  role: string
  onComplete: (message: string) => void
}

async function runOperation(body: Record<string, unknown>) {
  const response = await fetch('/api/app/operations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const result = (await response.json()) as { error?: string; result?: Record<string, unknown> }
  if (!response.ok) throw new Error(result.error ?? 'Unable to complete the production action.')
  return result.result
}

const formatDate = (value: string | null) =>
  value
    ? new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(
        new Date(value),
      )
    : 'Not set'

export function MaterialsProductionPanel({ data, role, onComplete }: Props) {
  const router = useRouter()
  const [error, setError] = useState('')
  const [pending, setPending] = useState('')
  const [materialCode, setMaterialCode] = useState('')
  const [materialName, setMaterialName] = useState('')
  const [materialType, setMaterialType] = useState('Fabric')
  const [unit, setUnit] = useState('meters')
  const [quantityOnHand, setQuantityOnHand] = useState(0)
  const [materialReorderPoint, setMaterialReorderPoint] = useState(20)
  const [materialSafetyStock, setMaterialSafetyStock] = useState(10)
  const [receiptMaterialId, setReceiptMaterialId] = useState(data.materials[0]?.id ?? '')
  const [receiptQuantity, setReceiptQuantity] = useState(1)
  const [receiptReference, setReceiptReference] = useState('')
  const [adjustMaterialId, setAdjustMaterialId] = useState(data.materials[0]?.id ?? '')
  const [adjustChange, setAdjustChange] = useState(0)
  const [adjustReason, setAdjustReason] = useState('')
  const [workVariantId, setWorkVariantId] = useState(data.variants[0]?.id ?? '')
  const [workWarehouseId, setWorkWarehouseId] = useState(
    data.locations.find((location) => location.isDefault)?.id ?? data.locations[0]?.id ?? '',
  )
  const [workQuantity, setWorkQuantity] = useState(1)
  const [workDueDate, setWorkDueDate] = useState('')
  const [workNotes, setWorkNotes] = useState('')
  const [workMaterials, setWorkMaterials] = useState<
    Array<{ materialId: string; quantityRequired: number }>
  >([])
  const [materialLineId, setMaterialLineId] = useState(data.materials[0]?.id ?? '')
  const [materialLineQuantity, setMaterialLineQuantity] = useState(1)
  const [openForm, setOpenForm] = useState<
    '' | 'add-material' | 'receive-material' | 'adjust-material' | 'work-order'
  >('')

  const canManage = ['administrator', 'manager', 'inventory'].includes(role)

  async function act(key: string, body: Record<string, unknown>, message: string) {
    if (pending) return false
    setPending(key)
    setError('')
    try {
      await runOperation(body)
      onComplete(message)
      router.refresh()
      return true
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Unable to continue.')
      return false
    } finally {
      setPending('')
    }
  }

  async function createMaterial() {
    const ok = await act(
      'create-material',
      {
        action: 'create-material',
        materialCode,
        materialName,
        materialType,
        unit,
        quantityOnHand,
        reorderPoint: materialReorderPoint,
        safetyStock: materialSafetyStock,
      },
      `Material ${materialName} added.`,
    )
    if (!ok) return
    setOpenForm('')
    setMaterialCode('')
    setMaterialName('')
  }

  async function receiveMaterial() {
    const ok = await act(
      'receive-material',
      {
        action: 'receive-material',
        materialId: receiptMaterialId,
        quantity: receiptQuantity,
        reference: receiptReference,
      },
      'Material receipt recorded.',
    )
    if (!ok) return
    setOpenForm('')
    setReceiptReference('')
  }

  async function adjustMaterial() {
    const ok = await act(
      'adjust-material',
      {
        action: 'adjust-material',
        materialId: adjustMaterialId,
        change: adjustChange,
        reason: adjustReason,
      },
      'Material adjustment recorded.',
    )
    if (!ok) return
    setOpenForm('')
    setAdjustChange(0)
    setAdjustReason('')
  }

  async function createWorkOrder() {
    const variant = data.variants.find((item) => item.id === workVariantId)
    const ok = await act(
      'create-work-order',
      {
        action: 'create-work-order',
        variantId: workVariantId,
        warehouseId: workWarehouseId,
        quantity: workQuantity,
        dueDate: workDueDate || undefined,
        notes: workNotes,
        materials: workMaterials,
      },
      `Work order for ${variant?.sku ?? 'variant'} drafted.`,
    )
    if (!ok) return
    setOpenForm('')
    setWorkNotes('')
    setWorkDueDate('')
  }

  return (
    <div className="space-y-6">
      {error && openForm === '' && <p className="form-error">{error}</p>}

      <div className="flex flex-wrap gap-3">
        {canManage && (
          <button className="primary-button" onClick={() => setOpenForm('add-material')} type="button">
            <Plus size={15} /> Add material
          </button>
        )}
        <button
          className="secondary-button"
          onClick={() => setOpenForm('receive-material')}
          type="button"
        >
          <Plus size={15} /> Receive material
        </button>
        {canManage && (
          <button
            className="secondary-button"
            onClick={() => setOpenForm('adjust-material')}
            type="button"
          >
            <Plus size={15} /> Adjust material
          </button>
        )}
        <button
          className="secondary-button"
          onClick={() => setOpenForm('work-order')}
          type="button"
        >
          <Plus size={15} /> New work order
        </button>
      </div>

      <section className="surface">
        <div className="section-heading">
          <div>
            <h2>Raw materials</h2>
            <p>Fabric, trims, and packaging reserved for open work orders.</p>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Material</th>
                <th>Type</th>
                <th>On hand</th>
                <th>Reserved</th>
                <th>Available</th>
                <th>Reorder at</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {data.materials.map((material) => (
                <tr key={material.id}>
                  <td>
                    <strong>{material.name}</strong>
                    <small>{material.code}</small>
                  </td>
                  <td>{material.type}</td>
                  <td>
                    {material.onHand} {material.unit}
                  </td>
                  <td>{material.reserved}</td>
                  <td>{material.available}</td>
                  <td>{material.reorderPoint}</td>
                  <td>
                    <span
                      className={`status ${
                        material.available <= material.reorderPoint ? 'status-amber' : 'status-green'
                      }`}
                    >
                      {material.available <= material.reorderPoint ? 'Low stock' : 'Healthy'}
                    </span>
                  </td>
                </tr>
              ))}
              {!data.materials.length && (
                <tr>
                  <td colSpan={7}>No materials tracked yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="surface">
        <div className="section-heading">
          <div>
            <h2>Work orders</h2>
            <p>Draft → Released → In progress → Completed. Cancel before starting only.</p>
          </div>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Work order</th>
                <th>Finished item</th>
                <th>Warehouse / qty</th>
                <th>Materials</th>
                <th>Due</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.workOrders.map((order) => {
                const next =
                  order.status === 'draft'
                    ? 'release'
                    : order.status === 'released'
                      ? 'start'
                      : order.status === 'in-progress'
                        ? 'complete'
                        : null
                return (
                  <tr key={order.id}>
                    <td>
                      <strong>{order.number}</strong>
                      <small>{order.notes ?? ''}</small>
                    </td>
                    <td>
                      {order.product}
                      <small>{order.sku ?? 'Unassigned variant'}</small>
                    </td>
                    <td>
                      {order.warehouse} × {order.quantity}
                    </td>
                    <td>
                      {order.materials.length
                        ? order.materials
                            .map(
                              (line) =>
                                `${line.material}: ${line.consumed}/${line.required} ${line.unit}`,
                            )
                            .join(', ')
                        : 'No material lines'}
                    </td>
                    <td>{formatDate(order.dueDate)}</td>
                    <td>
                      <span className="status status-neutral">{order.status}</span>
                    </td>
                    <td>
                      {next && (
                        <button
                          className="text-action"
                          disabled={pending !== ''}
                          onClick={() =>
                            void act(
                              `work-${order.id}-${next}`,
                              {
                                action: 'transition-work-order',
                                workOrderId: order.id,
                                workOrderAction: next,
                              },
                              `${order.number} ${next === 'complete' ? 'completed' : `${next}ed`}.`,
                            )
                          }
                          type="button"
                        >
                          {next === 'start'
                            ? 'Start & consume'
                            : next === 'complete'
                              ? 'Complete'
                              : 'Release'}
                        </button>
                      )}
                      {['draft', 'released'].includes(order.status) && (
                        <button
                          className="text-action ml-2"
                          disabled={pending !== ''}
                          onClick={() =>
                            void act(
                              `work-${order.id}-cancel`,
                              {
                                action: 'transition-work-order',
                                workOrderId: order.id,
                                workOrderAction: 'cancel',
                              },
                              `${order.number} cancelled.`,
                            )
                          }
                          type="button"
                        >
                          Cancel
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
              {!data.workOrders.length && (
                <tr>
                  <td colSpan={7}>No work orders recorded yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {openForm === 'add-material' && (
        <FormModal onClose={() => setOpenForm('')} title="Add material">
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault()
              void createMaterial()
            }}
          >
            {error && <p className="form-error">{error}</p>}
            <input
              aria-label="Material code"
              className="field"
              onChange={(event) => setMaterialCode(event.target.value)}
              placeholder="Material code"
              required
              value={materialCode}
            />
            <input
              aria-label="Material name"
              className="field"
              onChange={(event) => setMaterialName(event.target.value)}
              placeholder="Material name"
              required
              value={materialName}
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                aria-label="Material type"
                className="field"
                onChange={(event) => setMaterialType(event.target.value)}
                value={materialType}
              >
                <option value="Fabric">Fabric</option>
                <option value="Trim">Trim</option>
                <option value="Packaging">Packaging</option>
              </select>
              <input
                aria-label="Unit"
                className="field"
                onChange={(event) => setUnit(event.target.value)}
                placeholder="Unit"
                value={unit}
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <label>
                <span className="form-label">Opening</span>
                <input
                  className="field"
                  min={0}
                  onChange={(event) => setQuantityOnHand(Number(event.target.value))}
                  type="number"
                  value={quantityOnHand}
                />
              </label>
              <label>
                <span className="form-label">Reorder</span>
                <input
                  className="field"
                  min={0}
                  onChange={(event) => setMaterialReorderPoint(Number(event.target.value))}
                  type="number"
                  value={materialReorderPoint}
                />
              </label>
              <label>
                <span className="form-label">Safety</span>
                <input
                  className="field"
                  min={0}
                  onChange={(event) => setMaterialSafetyStock(Number(event.target.value))}
                  type="number"
                  value={materialSafetyStock}
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button className="secondary-button" onClick={() => setOpenForm('')} type="button">
                Cancel
              </button>
              <button className="primary-button" disabled={pending !== ''} type="submit">
                <Plus size={15} /> Add material
              </button>
            </div>
          </form>
        </FormModal>
      )}

      {openForm === 'receive-material' && (
        <FormModal onClose={() => setOpenForm('')} title="Receive material">
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault()
              void receiveMaterial()
            }}
          >
            {error && <p className="form-error">{error}</p>}
            <select
              aria-label="Material to receive"
              className="field"
              onChange={(event) => setReceiptMaterialId(event.target.value)}
              value={receiptMaterialId}
            >
              {data.materials.map((material) => (
                <option key={material.id} value={material.id}>
                  {material.name} ({material.onHand} {material.unit})
                </option>
              ))}
            </select>
            <input
              aria-label="Receive quantity"
              className="field"
              min={1}
              onChange={(event) => setReceiptQuantity(Number(event.target.value))}
              type="number"
              value={receiptQuantity}
            />
            <input
              aria-label="Receipt reference"
              className="field"
              onChange={(event) => setReceiptReference(event.target.value)}
              placeholder="Supplier delivery reference"
              value={receiptReference}
            />
            <div className="flex justify-end gap-2">
              <button className="secondary-button" onClick={() => setOpenForm('')} type="button">
                Cancel
              </button>
              <button
                className="primary-button"
                disabled={pending !== '' || !receiptMaterialId || receiptQuantity <= 0}
                type="submit"
              >
                {pending === 'receive-material' ? (
                  <RefreshCw className="animate-spin" size={15} />
                ) : (
                  <Plus size={15} />
                )}
                Record receipt
              </button>
            </div>
          </form>
        </FormModal>
      )}

      {openForm === 'adjust-material' && (
        <FormModal onClose={() => setOpenForm('')} title="Adjust material">
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault()
              void adjustMaterial()
            }}
          >
            {error && <p className="form-error">{error}</p>}
            <select
              aria-label="Material to adjust"
              className="field"
              onChange={(event) => setAdjustMaterialId(event.target.value)}
              value={adjustMaterialId}
            >
              {data.materials.map((material) => (
                <option key={material.id} value={material.id}>
                  {material.name} ({material.onHand} {material.unit})
                </option>
              ))}
            </select>
            <input
              aria-label="Material quantity change"
              className="field"
              onChange={(event) => setAdjustChange(Number(event.target.value))}
              placeholder="-2 or 4"
              type="number"
              value={adjustChange === 0 ? '' : adjustChange}
            />
            <input
              aria-label="Adjustment reason"
              className="field"
              onChange={(event) => setAdjustReason(event.target.value)}
              placeholder="Reason for adjustment"
              required
              value={adjustReason}
            />
            <div className="flex justify-end gap-2">
              <button className="secondary-button" onClick={() => setOpenForm('')} type="button">
                Cancel
              </button>
              <button
                className="primary-button"
                disabled={
                  pending !== '' || !adjustMaterialId || adjustChange === 0 || !adjustReason.trim()
                }
                type="submit"
              >
                Record adjustment
              </button>
            </div>
          </form>
        </FormModal>
      )}

      {openForm === 'work-order' && (
        <FormModal
          onClose={() => setOpenForm('')}
          subtitle="Requirements are per work order. Starting consumes materials; completing adds finished goods to the selected warehouse."
          title="New work order"
        >
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault()
              void createWorkOrder()
            }}
          >
            {error && <p className="form-error sm:col-span-2">{error}</p>}
            <label>
              <span className="form-label">Finished variant</span>
              <select
                className="field"
                onChange={(event) => setWorkVariantId(event.target.value)}
                value={workVariantId}
              >
                {data.variants.map((variant) => (
                  <option key={variant.id} value={variant.id}>
                    {variant.sku} — {variant.product}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="form-label">Warehouse</span>
              <select
                className="field"
                onChange={(event) => setWorkWarehouseId(event.target.value)}
                value={workWarehouseId}
              >
                {data.locations.map((location) => (
                  <option key={location.id} value={location.id}>
                    {location.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="form-label">Quantity</span>
              <input
                className="field"
                min={1}
                onChange={(event) => setWorkQuantity(Number(event.target.value))}
                required
                type="number"
                value={workQuantity}
              />
            </label>
            <label>
              <span className="form-label">Due date</span>
              <input
                className="field"
                onChange={(event) => setWorkDueDate(event.target.value)}
                type="date"
                value={workDueDate}
              />
            </label>
            <label className="sm:col-span-2">
              <span className="form-label">Notes</span>
              <input
                className="field"
                onChange={(event) => setWorkNotes(event.target.value)}
                value={workNotes}
              />
            </label>
            <div className="sm:col-span-2">
              <span className="form-label">Material requirements</span>
              <div className="mt-2 flex flex-wrap gap-2">
                <select
                  aria-label="Material requirement"
                  className="field max-w-xs"
                  onChange={(event) => setMaterialLineId(event.target.value)}
                  value={materialLineId}
                >
                  {data.materials.map((material) => (
                    <option key={material.id} value={material.id}>
                      {material.name} ({material.available} {material.unit} available)
                    </option>
                  ))}
                </select>
                <input
                  aria-label="Required quantity"
                  className="field max-w-28"
                  min={1}
                  onChange={(event) => setMaterialLineQuantity(Number(event.target.value))}
                  type="number"
                  value={materialLineQuantity}
                />
                <button
                  className="secondary-button"
                  disabled={!materialLineId || materialLineQuantity <= 0}
                  onClick={() => {
                    if (!data.materials.some((material) => material.id === materialLineId)) return
                    setWorkMaterials((lines) => [
                      ...lines.filter((line) => line.materialId !== materialLineId),
                      { materialId: materialLineId, quantityRequired: materialLineQuantity },
                    ])
                  }}
                  type="button"
                >
                  Add requirement
                </button>
              </div>
              {workMaterials.length > 0 && (
                <ul className="mt-2 space-y-1 text-sm text-slate-600">
                  {workMaterials.map((line) => (
                    <li key={line.materialId}>
                      {data.materials.find((material) => material.id === line.materialId)?.name} ×{' '}
                      {line.quantityRequired}
                      <button
                        className="text-action ml-2"
                        onClick={() =>
                          setWorkMaterials((lines) =>
                            lines.filter((item) => item.materialId !== line.materialId),
                          )
                        }
                        type="button"
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <button className="secondary-button" onClick={() => setOpenForm('')} type="button">
                Cancel
              </button>
              <button
                className="primary-button"
                disabled={pending !== '' || !workVariantId || !workWarehouseId || workQuantity <= 0}
                type="submit"
              >
                {pending === 'create-work-order' ? (
                  <RefreshCw className="animate-spin" size={15} />
                ) : (
                  <Plus size={15} />
                )}
                Draft work order
              </button>
            </div>
          </form>
        </FormModal>
      )}
    </div>
  )
}
