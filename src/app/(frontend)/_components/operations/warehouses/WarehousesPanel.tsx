'use client'

import { Plus, RefreshCw, Trash2 } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import type { OperationsData } from '@/backend/operations/data'
import { FormModal } from '../FormModal'
import { SkuLink } from '../SkuLink'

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
  if (!response.ok) throw new Error(result.error ?? 'Unable to complete the warehouse action.')
  return result.result
}

const formatDate = (value: string | null) =>
  value
    ? new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' }).format(
        new Date(value),
      )
    : 'Not set'

export function WarehousesPanel({ data, role, onComplete }: Props) {
  const router = useRouter()
  const [error, setError] = useState('')
  const [pending, setPending] = useState('')
  const [warehouseCode, setWarehouseCode] = useState('')
  const [warehouseName, setWarehouseName] = useState('')
  const [address, setAddress] = useState('')
  const [contactPerson, setContactPerson] = useState('')
  const [contactPhone, setContactPhone] = useState('')
  const [warehouseFormOpen, setWarehouseFormOpen] = useState(false)
  const [previewTransferId, setPreviewTransferId] = useState('')
  const [editingLocationId, setEditingLocationId] = useState('')
  const [editName, setEditName] = useState('')
  const [editAddress, setEditAddress] = useState('')
  const [editContactPerson, setEditContactPerson] = useState('')
  const [editContactPhone, setEditContactPhone] = useState('')
  const [rowAction, setRowAction] = useState<{
    mode: 'adjust' | 'stock-in' | 'stock-out' | 'movements' | 'transfer'
    variantId: string
    sku: string
    warehouseId: string
    warehouse: string
  } | null>(null)
  const [actionQuantity, setActionQuantity] = useState(1)
  const [actionReason, setActionReason] = useState('')
  const [transferTargetId, setTransferTargetId] = useState('')
  const [sourceId, setSourceId] = useState(data.locations[0]?.id ?? '')
  const [destinationId, setDestinationId] = useState(
    data.locations.find((location) => !location.isDefault)?.id ?? '',
  )
  const [transferLines, setTransferLines] = useState<Array<{ variantId: string; quantity: number }>>(
    [{ variantId: data.variants[0]?.id ?? '', quantity: 1 }],
  )
  const [transferNotes, setTransferNotes] = useState('')
  const [transferFormOpen, setTransferFormOpen] = useState(false)
  const [selectedLocation, setSelectedLocation] = useState('all')
  const [inventorySearch, setInventorySearch] = useState('')
  const [inventoryStockFilter, setInventoryStockFilter] = useState('all')
  const [inventorySort, setInventorySort] = useState<'onHand' | 'reserved' | 'available'>('onHand')

  const canManage = ['administrator', 'manager', 'inventory'].includes(role)
  const activeLocations = data.locations.filter((location) => location.active)
  const inventory = data.locationInventory
    .filter((item) => selectedLocation === 'all' || item.warehouseId === selectedLocation)
    .filter((item) => {
      const needle = inventorySearch.trim().toLowerCase()
      if (!needle) return true
      return `${item.warehouse} ${item.product} ${item.sku}`.toLowerCase().includes(needle)
    })
    .filter((item) => {
      if (inventoryStockFilter === 'out') return item.onHand <= 0
      if (inventoryStockFilter === 'low') return item.onHand > 0 && item.onHand <= item.reorderPoint
      if (inventoryStockFilter === 'over') return item.onHand > item.reorderPoint * 3
      if (inventoryStockFilter === 'in') return item.onHand > 0
      return true
    })
    .sort((a, b) => b[inventorySort] - a[inventorySort])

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

  async function createWarehouse() {
    const ok = await act(
      'create-warehouse',
      {
        action: 'create-warehouse',
        warehouseCode,
        warehouseName,
        address,
        contactPerson,
        contactPhone,
      },
      `Warehouse ${warehouseName} added.`,
    )
    if (!ok) return
    setWarehouseFormOpen(false)
    setWarehouseCode('')
    setWarehouseName('')
    setAddress('')
    setContactPerson('')
    setContactPhone('')
  }

  async function createTransfer() {
    const ok = await act(
      'create-transfer',
      {
        action: 'create-transfer',
        sourceWarehouseId: sourceId,
        destinationWarehouseId: destinationId,
        notes: transferNotes,
        items: transferLines.map((line) => ({
          variantId: line.variantId,
          quantity: Number(line.quantity),
        })),
      },
      'Stock transfer drafted.',
    )
    if (!ok) return
    setTransferFormOpen(false)
    setTransferNotes('')
  }

  function startEditLocation(location: OperationsData['locations'][number]) {
    setEditingLocationId(location.id)
    setEditName(location.name)
    setEditAddress(location.address ?? '')
    setEditContactPerson(location.contactPerson ?? '')
    setEditContactPhone(location.contactPhone ?? '')
  }

  async function saveEditLocation() {
    const ok = await act(
      'update-warehouse',
      {
        action: 'update-warehouse',
        warehouseId: editingLocationId,
        warehouseName: editName,
        address: editAddress,
        contactPerson: editContactPerson,
        contactPhone: editContactPhone,
      },
      'Warehouse updated.',
    )
    if (ok) setEditingLocationId('')
  }

  async function runRowStock() {
    if (!rowAction) return
    const magnitude = Math.abs(Math.trunc(actionQuantity)) || 1
    const change =
      rowAction.mode === 'adjust'
        ? Math.trunc(actionQuantity)
        : rowAction.mode === 'stock-out'
          ? -magnitude
          : magnitude
    const ok = await act(
      'row-stock',
      {
        action: 'adjust-stock',
        variantId: rowAction.variantId,
        warehouseId: rowAction.warehouseId,
        change,
        reason: actionReason || 'Manual adjustment',
        reference: 'ADMIN',
      },
      'Stock updated.',
    )
    if (ok) {
      setRowAction(null)
      setActionQuantity(1)
      setActionReason('')
    }
  }

  async function runRowTransfer() {
    if (!rowAction) return
    const ok = await act(
      'row-transfer',
      {
        action: 'create-transfer',
        sourceWarehouseId: rowAction.warehouseId,
        destinationWarehouseId: transferTargetId,
        items: [
          { variantId: rowAction.variantId, quantity: Math.abs(Math.trunc(actionQuantity)) || 1 },
        ],
      },
      'Stock transfer drafted.',
    )
    if (ok) {
      setRowAction(null)
      setActionQuantity(1)
    }
  }

  function openRow(mode: NonNullable<typeof rowAction>['mode'], item: OperationsData['locationInventory'][number]) {
    setRowAction({
      mode,
      variantId: item.variantId,
      sku: item.sku,
      warehouseId: item.warehouseId,
      warehouse: item.warehouse,
    })
    setActionQuantity(1)
    setActionReason('')
    setTransferTargetId(data.locations.find((location) => location.id !== item.warehouseId)?.id ?? '')
  }

  return (
    <div className="space-y-6">
      {error && <p className="form-error">{error}</p>}
      <section className="surface">
        <div className="section-heading">
          <div>
            <h2>Locations & inventory</h2>
            <p>Stock, reservations, reorder points, and commitments by warehouse.</p>
          </div>
        </div>
        <div className="table-wrap max-h-80 overflow-y-auto">
          <table>
            <thead>
              <tr>
                <th>Location</th>
                <th>Code</th>
                <th>Contact</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.locations.map((location) => (
                <tr key={location.id}>
                  <td>
                    <strong>{location.name}</strong>
                    <small>{location.address ?? 'No address'}</small>
                  </td>
                  <td>{location.code}</td>
                  <td>
                    {location.contactPerson ?? 'Not set'}
                    <small>{location.contactPhone ?? ''}</small>
                  </td>
                  <td>
                    <span className={`status ${location.active ? 'status-green' : 'status-neutral'}`}>
                      {location.isDefault ? 'Default' : location.active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td>
                    {canManage && (
                      <button
                        className="text-action"
                        onClick={() => startEditLocation(location)}
                        type="button"
                      >
                        Edit
                      </button>
                    )}
                    {canManage && !location.isDefault && location.active && (
                      <button
                        className="text-action"
                        disabled={pending !== ''}
                        onClick={() =>
                          void act(
                            `default-${location.id}`,
                            { action: 'set-warehouse-default', warehouseId: location.id },
                            `${location.name} is now the default warehouse.`,
                          )
                        }
                        type="button"
                      >
                        Make default
                      </button>
                    )}
                    {canManage && !location.isDefault && (
                      <button
                        className="text-action ml-2"
                        disabled={pending !== ''}
                        onClick={() =>
                          void act(
                            `active-${location.id}`,
                            {
                              action: 'set-warehouse-active',
                              warehouseId: location.id,
                              active: !location.active,
                            },
                            `${location.name} ${location.active ? 'deactivated' : 'activated'}.`,
                          )
                        }
                        type="button"
                      >
                        {location.active ? 'Deactivate' : 'Activate'}
                      </button>
                    )}
                    {canManage && !location.isDefault && (
                      <button
                        className="text-action ml-2"
                        disabled={pending !== ''}
                        onClick={() =>
                          void act(
                            `delete-${location.id}`,
                            { action: 'delete-warehouse', warehouseId: location.id },
                            `${location.name} deleted.`,
                          )
                        }
                        type="button"
                      >
                        Delete
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {!data.locations.length && (
                <tr>
                  <td colSpan={5}>No warehouses configured yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="surface">
        <div className="section-heading">
          <div>
            <h2>Inventory by location</h2>
            <p>Reserved units cover customer orders awaiting preparation or handoff.</p>
          </div>
          <select
            aria-label="Filter by location"
            className="field max-w-xs"
            onChange={(event) => setSelectedLocation(event.target.value)}
            value={selectedLocation}
          >
            <option value="all">All locations</option>
            {data.locations.map((location) => (
              <option key={location.id} value={location.id}>
                {location.name}
              </option>
            ))}
          </select>
          <input
            aria-label="Search by location, product, or SKU"
            className="field max-w-xs"
            onChange={(event) => setInventorySearch(event.target.value)}
            placeholder="Search location, product, SKU"
            type="search"
            value={inventorySearch}
          />
          <select
            aria-label="Filter by stock state"
            className="field max-w-40"
            onChange={(event) => setInventoryStockFilter(event.target.value)}
            value={inventoryStockFilter}
          >
            <option value="all">All stock</option>
            <option value="in">In stock</option>
            <option value="low">Low stock</option>
            <option value="out">Out of stock</option>
            <option value="over">Overstock</option>
          </select>
          <select
            aria-label="Sort by"
            className="field max-w-40"
            onChange={(event) =>
              setInventorySort(event.target.value as 'onHand' | 'reserved' | 'available')
            }
            value={inventorySort}
          >
            <option value="onHand">Sort: On hand</option>
            <option value="reserved">Sort: Reserved</option>
            <option value="available">Sort: Available</option>
          </select>
        </div>
        <div className="table-wrap max-h-[34rem] overflow-y-auto">
          <table>
            <thead>
              <tr>
                <th>Location</th>
                <th>SKU</th>
                <th>Product</th>
                <th>On hand</th>
                <th>Reserved</th>
                <th>Available</th>
                <th>Reorder point</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {inventory.map((item) => (
                <tr key={`${item.warehouseId}-${item.variantId}`}>
                  <td>
                    <strong>{item.warehouse}</strong>
                    <small>{item.warehouseCode}</small>
                  </td>
                  <td><SkuLink sku={item.sku} /></td>
                  <td>{item.product}</td>
                  <td>{item.onHand}</td>
                  <td>{item.reserved}</td>
                  <td>{item.available}</td>
                  <td>
                    <span
                      className={
                        item.available <= item.reorderPoint ? 'text-amber-700' : undefined
                      }
                    >
                      {item.reorderPoint}
                    </span>
                  </td>
                  <td>
                    <button className="text-action" onClick={() => openRow('movements', item)} type="button">
                      Movements
                    </button>
                    {canManage && (
                      <>
                        <button
                          className="text-action ml-2"
                          onClick={() => openRow('adjust', item)}
                          type="button"
                        >
                          Adjust
                        </button>
                        <button
                          className="text-action ml-2"
                          onClick={() => openRow('stock-in', item)}
                          type="button"
                        >
                          Stock in
                        </button>
                        <button
                          className="text-action ml-2"
                          onClick={() => openRow('stock-out', item)}
                          type="button"
                        >
                          Stock out
                        </button>
                        <button
                          className="text-action ml-2"
                          onClick={() => openRow('transfer', item)}
                          type="button"
                        >
                          Transfer
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
              {!inventory.length && (
                <tr>
                  <td colSpan={8}>No inventory rows for this location yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {canManage && (
        <div className="flex flex-wrap gap-3">
          <button
            className="primary-button"
            onClick={() => setWarehouseFormOpen(true)}
            type="button"
          >
            <Plus size={15} /> Add warehouse
          </button>
        </div>
      )}

      {warehouseFormOpen && (
        <FormModal onClose={() => setWarehouseFormOpen(false)} title="Add warehouse" subtitle="Create an internal, partner, or returns location.">
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault()
              void createWarehouse()
            }}
          >
            {error && <p className="form-error sm:col-span-2">{error}</p>}
            <label>
              <span className="form-label">Code</span>
              <input
                className="field"
                maxLength={20}
                onChange={(event) => setWarehouseCode(event.target.value)}
                placeholder="CEBU-01"
                required
                value={warehouseCode}
              />
            </label>
            <label>
              <span className="form-label">Name</span>
              <input
                className="field"
                onChange={(event) => setWarehouseName(event.target.value)}
                required
                value={warehouseName}
              />
            </label>
            <label>
              <span className="form-label">Address</span>
              <input
                className="field"
                onChange={(event) => setAddress(event.target.value)}
                value={address}
              />
            </label>
            <label>
              <span className="form-label">Contact person</span>
              <input
                className="field"
                onChange={(event) => setContactPerson(event.target.value)}
                value={contactPerson}
              />
            </label>
            <label>
              <span className="form-label">Contact phone</span>
              <input
                className="field"
                onChange={(event) => setContactPhone(event.target.value)}
                value={contactPhone}
              />
            </label>
            <div className="flex items-end justify-end gap-2 sm:col-span-2">
              <button
                className="secondary-button"
                onClick={() => setWarehouseFormOpen(false)}
                type="button"
              >
                Cancel
              </button>
              <button className="primary-button" disabled={pending !== ''} type="submit">
                <Plus size={15} /> Add warehouse
              </button>
            </div>
          </form>
        </FormModal>
      )}

      <section className="surface">
        <div className="section-heading">
          <div>
            <h2>Transfer history</h2>
            <p>Track transfers from out-for-transfer through delivered.</p>
          </div>
          {canManage && activeLocations.length >= 2 && (
            <button
              className="primary-button"
              onClick={() => setTransferFormOpen(true)}
              type="button"
            >
              <Plus size={15} /> Create transfer
            </button>
          )}
        </div>
        {canManage && activeLocations.length >= 2 && transferFormOpen && (
          <FormModal onClose={() => setTransferFormOpen(false)} title="Create stock transfer">
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault()
              void createTransfer()
            }}
          >
            <label>
              <span className="form-label">From</span>
              <select
                className="field"
                onChange={(event) => setSourceId(event.target.value)}
                value={sourceId}
              >
                {activeLocations.map((location) => (
                  <option key={location.id} value={location.id}>
                    {location.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="form-label">To</span>
              <select
                className="field"
                onChange={(event) => setDestinationId(event.target.value)}
                value={destinationId}
              >
                <option value="">Choose destination</option>
                {activeLocations
                  .filter((location) => location.id !== sourceId)
                  .map((location) => (
                    <option key={location.id} value={location.id}>
                      {location.name}
                    </option>
                  ))}
              </select>
            </label>
            <div className="sm:col-span-2">
              <span className="form-label">Transfer lines</span>
              {transferLines.map((line, index) => (
                <div className="mt-2 flex gap-2" key={index}>
                  <select
                    aria-label={`Variant for line ${index + 1}`}
                    className="field"
                    onChange={(event) =>
                      setTransferLines((lines) =>
                        lines.map((item, itemIndex) =>
                          itemIndex === index ? { ...item, variantId: event.target.value } : item,
                        ),
                      )
                    }
                    value={line.variantId}
                  >
                    {data.variants.map((variant) => (
                      <option key={variant.id} value={variant.id}>
                        {variant.sku} — {variant.product} ({variant.stock} on hand)
                      </option>
                    ))}
                  </select>
                  <input
                    aria-label={`Quantity for line ${index + 1}`}
                    className="field max-w-28"
                    min={1}
                    onChange={(event) =>
                      setTransferLines((lines) =>
                        lines.map((item, itemIndex) =>
                          itemIndex === index
                            ? { ...item, quantity: Number(event.target.value) }
                            : item,
                        ),
                      )
                    }
                    required
                    type="number"
                    value={line.quantity}
                  />
                  {transferLines.length > 1 && (
                    <button
                      aria-label="Remove transfer line"
                      className="icon-button"
                      onClick={() =>
                        setTransferLines((lines) => lines.filter((_, itemIndex) => itemIndex !== index))
                      }
                      type="button"
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              ))}
              <button
                className="text-action mt-2"
                onClick={() =>
                  setTransferLines((lines) => [
                    ...lines,
                    { variantId: data.variants[0]?.id ?? '', quantity: 1 },
                  ])
                }
                type="button"
              >
                + Add line
              </button>
            </div>
            <label>
              <span className="form-label">Notes</span>
              <input
                className="field"
                onChange={(event) => setTransferNotes(event.target.value)}
                value={transferNotes}
              />
            </label>
            <div className="flex items-end">
              <button
                className="primary-button"
                disabled={pending !== '' || !sourceId || !destinationId || sourceId === destinationId}
                type="submit"
              >
                {pending === 'create-transfer' ? (
                  <RefreshCw className="animate-spin" size={15} />
                ) : (
                  <Plus size={15} />
                )}
                Draft transfer
              </button>
            </div>
          </form>
          </FormModal>
        )}
        <div className="table-wrap max-h-80 overflow-y-auto">
          <table>
            <thead>
              <tr>
                <th>Transfer</th>
                <th>Route</th>
                <th>Lines / units</th>
                <th>Shipped</th>
                <th>Status</th>
                <th>Next step</th>
              </tr>
            </thead>
            <tbody>
              {data.transfers.map((transfer) => (
                <tr key={transfer.id}>
                  <td>
                    <strong>{transfer.number}</strong>
                    <small>{transfer.notes ?? formatDate(transfer.createdAt)}</small>
                  </td>
                  <td>
                    {transfer.source} → {transfer.destination}
                  </td>
                  <td>
                    {transfer.itemCount} lines · {transfer.totalUnits} units
                  </td>
                  <td>{formatDate(transfer.shippedAt)}</td>
                  <td>
                    <span className="status status-neutral">
                      {transfer.trackingStatus
                        ? transfer.trackingStatus.replaceAll('_', ' ')
                        : transfer.status}
                    </span>
                  </td>
                  <td>
                    <button
                      className="text-action"
                      onClick={() => setPreviewTransferId(transfer.id)}
                      type="button"
                    >
                      Preview
                    </button>
                    {canManage && transfer.status === 'pending' && (
                      <>
                        <button
                          className="text-action ml-2"
                          disabled={pending !== ''}
                          onClick={() =>
                            void act(
                              `ship-${transfer.id}`,
                              { action: 'ship-transfer', transferId: transfer.id },
                              `${transfer.number} shipped.`,
                            )
                          }
                          type="button"
                        >
                          Ship
                        </button>
                        <button
                          className="text-action ml-2"
                          disabled={pending !== ''}
                          onClick={() =>
                            void act(
                              `cancel-${transfer.id}`,
                              { action: 'cancel-transfer', transferId: transfer.id },
                              `${transfer.number} cancelled.`,
                            )
                          }
                          type="button"
                        >
                          Cancel
                        </button>
                      </>
                    )}
                    {canManage && transfer.status === 'in-transit' && (
                      <>
                        {transfer.trackingStatus !== 'offloading' && (
                          <button
                            className="text-action"
                            disabled={pending !== ''}
                            onClick={() =>
                              void act(
                                `advance-${transfer.id}`,
                                {
                                  action: 'advance-transfer',
                                  transferId: transfer.id,
                                  nextStatus:
                                    transfer.trackingStatus === 'near_warehouse'
                                      ? 'offloading'
                                      : 'near_warehouse',
                                },
                                `${transfer.number} updated.`,
                              )
                            }
                            type="button"
                          >
                            {transfer.trackingStatus === 'near_warehouse'
                              ? 'Offloading'
                              : 'Near Warehouse'}
                          </button>
                        )}
                        <button
                          className="text-action ml-2"
                          disabled={pending !== ''}
                          onClick={() =>
                            void act(
                              `receive-${transfer.id}`,
                              { action: 'receive-transfer', transferId: transfer.id },
                              `${transfer.number} received at ${transfer.destination}.`,
                            )
                          }
                          type="button"
                        >
                          Confirm receipt
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
              {!data.transfers.length && (
                <tr>
                  <td colSpan={6}>No stock transfers recorded yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {previewTransferId &&
        (() => {
          const transfer = data.transfers.find((item) => item.id === previewTransferId)
          if (!transfer) return null
          return (
            <FormModal
              onClose={() => setPreviewTransferId('')}
              subtitle={`${transfer.source} → ${transfer.destination}`}
              title={`Transfer ${transfer.number}`}
            >
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <span className="text-slate-500">Status</span>
                    <p className="font-medium">{transfer.status}</p>
                  </div>
                  <div>
                    <span className="text-slate-500">Units</span>
                    <p className="font-medium">
                      {transfer.totalUnits} across {transfer.itemCount} lines
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">Shipped</span>
                    <p className="font-medium">{formatDate(transfer.shippedAt)}</p>
                  </div>
                  <div>
                    <span className="text-slate-500">Received</span>
                    <p className="font-medium">{formatDate(transfer.receivedAt)}</p>
                  </div>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Item</th>
                        <th>Size</th>
                        <th>Color</th>
                        <th>Qty</th>
                      </tr>
                    </thead>
                    <tbody>
                      {transfer.items.map((line) => (
                        <tr key={line.variantId}>
                          <td>
                            <strong>{line.sku}</strong>
                            <small>{line.product}</small>
                          </td>
                          <td>{line.size}</td>
                          <td>{line.color}</td>
                          <td>{line.quantity}</td>
                        </tr>
                      ))}
                      {!transfer.items.length && (
                        <tr>
                          <td colSpan={4}>No line items recorded.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
                {transfer.notes && <p className="text-sm text-slate-500">{transfer.notes}</p>}
              </div>
            </FormModal>
          )
        })()}

      {editingLocationId && (
        <FormModal onClose={() => setEditingLocationId('')} title="Edit warehouse">
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault()
              void saveEditLocation()
            }}
          >
            {error && <p className="form-error sm:col-span-2">{error}</p>}
            <label className="sm:col-span-2">
              <span className="form-label">Name</span>
              <input
                className="field"
                onChange={(event) => setEditName(event.target.value)}
                required
                value={editName}
              />
            </label>
            <label className="sm:col-span-2">
              <span className="form-label">Address</span>
              <input
                className="field"
                onChange={(event) => setEditAddress(event.target.value)}
                value={editAddress}
              />
            </label>
            <label>
              <span className="form-label">Contact person</span>
              <input
                className="field"
                onChange={(event) => setEditContactPerson(event.target.value)}
                value={editContactPerson}
              />
            </label>
            <label>
              <span className="form-label">Contact phone</span>
              <input
                className="field"
                onChange={(event) => setEditContactPhone(event.target.value)}
                value={editContactPhone}
              />
            </label>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <button
                className="secondary-button"
                onClick={() => setEditingLocationId('')}
                type="button"
              >
                Cancel
              </button>
              <button className="primary-button" disabled={pending !== ''} type="submit">
                Save changes
              </button>
            </div>
          </form>
        </FormModal>
      )}

      {rowAction && rowAction.mode === 'movements' && (
        <FormModal
          onClose={() => setRowAction(null)}
          subtitle={rowAction.warehouse}
          title={`Movements · ${rowAction.sku}`}
        >
          <div className="table-wrap max-h-[60vh] overflow-y-auto">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Type</th>
                  <th>Qty</th>
                  <th>Balance</th>
                  <th>Reference</th>
                </tr>
              </thead>
              <tbody>
                {data.transactions
                  .filter((entry) => entry.sku === rowAction.sku)
                  .map((entry) => (
                    <tr key={entry.id}>
                      <td>{formatDate(entry.date)}</td>
                      <td>{entry.type}</td>
                      <td>{entry.quantity}</td>
                      <td>{entry.balance}</td>
                      <td>{entry.reference}</td>
                    </tr>
                  ))}
                {!data.transactions.some((entry) => entry.sku === rowAction.sku) && (
                  <tr>
                    <td colSpan={5}>No movements recorded for this SKU.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="flex justify-end gap-2 pt-4">
            <button className="secondary-button" onClick={() => setRowAction(null)} type="button">
              Close
            </button>
          </div>
        </FormModal>
      )}

      {rowAction && ['adjust', 'stock-in', 'stock-out'].includes(rowAction.mode) && (
        <FormModal
          onClose={() => setRowAction(null)}
          subtitle={`${rowAction.sku} · ${rowAction.warehouse}`}
          title={
            rowAction.mode === 'adjust'
              ? 'Adjust stock'
              : rowAction.mode === 'stock-in'
                ? 'Stock in'
                : 'Stock out'
          }
        >
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault()
              void runRowStock()
            }}
          >
            {error && <p className="form-error">{error}</p>}
            <label>
              <span className="form-label">
                Quantity{rowAction.mode === 'adjust' ? ' (negative to reduce)' : ''}
              </span>
              <input
                className="field"
                onChange={(event) => setActionQuantity(Number(event.target.value))}
                type="number"
                value={actionQuantity}
              />
            </label>
            <label>
              <span className="form-label">Reason</span>
              <input
                className="field"
                onChange={(event) => setActionReason(event.target.value)}
                placeholder="Reason for this change"
                value={actionReason}
              />
            </label>
            <div className="flex justify-end gap-2">
              <button className="secondary-button" onClick={() => setRowAction(null)} type="button">
                Cancel
              </button>
              <button className="primary-button" disabled={pending !== ''} type="submit">
                Confirm
              </button>
            </div>
          </form>
        </FormModal>
      )}

      {rowAction && rowAction.mode === 'transfer' && (
        <FormModal
          onClose={() => setRowAction(null)}
          subtitle={`${rowAction.sku} from ${rowAction.warehouse}`}
          title="Transfer stock"
        >
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault()
              void runRowTransfer()
            }}
          >
            {error && <p className="form-error">{error}</p>}
            <label>
              <span className="form-label">Destination warehouse</span>
              <select
                className="field"
                onChange={(event) => setTransferTargetId(event.target.value)}
                value={transferTargetId}
              >
                {data.locations
                  .filter((location) => location.id !== rowAction.warehouseId && location.active)
                  .map((location) => (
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
                onChange={(event) => setActionQuantity(Number(event.target.value))}
                type="number"
                value={actionQuantity}
              />
            </label>
            <div className="flex justify-end gap-2">
              <button className="secondary-button" onClick={() => setRowAction(null)} type="button">
                Cancel
              </button>
              <button
                className="primary-button"
                disabled={pending !== '' || !transferTargetId}
                type="submit"
              >
                Draft transfer
              </button>
            </div>
          </form>
        </FormModal>
      )}
    </div>
  )
}
