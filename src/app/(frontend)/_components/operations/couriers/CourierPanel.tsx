'use client'

import { Plus } from 'lucide-react'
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
  if (!response.ok) throw new Error(result.error ?? 'Unable to complete the courier action.')
  return result.result
}

export function CourierPanel({ data, role, onComplete }: Props) {
  const router = useRouter()
  const [error, setError] = useState('')
  const [pending, setPending] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState('')
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [prefix, setPrefix] = useState('')
  const [contact, setContact] = useState('')

  const canManage = ['administrator', 'manager'].includes(role)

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

  function openCreate() {
    setEditingId('')
    setName('')
    setCode('')
    setPrefix('')
    setContact('')
    setFormOpen(true)
  }

  function openEdit(courier: OperationsData['couriers'][number]) {
    setEditingId(courier.id)
    setName(courier.name)
    setCode(courier.code)
    setPrefix(courier.prefix)
    setContact(courier.contact ?? '')
    setFormOpen(true)
  }

  async function save() {
    const ok = editingId
      ? await act(
          'update-courier',
          {
            action: 'update-courier',
            courierId: editingId,
            courierName: name,
            trackingPrefix: prefix,
            contact,
          },
          `${name} updated.`,
        )
      : await act(
          'create-courier',
          {
            action: 'create-courier',
            courierName: name,
            courierCode: code,
            trackingPrefix: prefix,
            contact,
          },
          `${name} added.`,
        )
    if (ok) setFormOpen(false)
  }

  return (
    <div className="space-y-6">
      {error && <p className="form-error">{error}</p>}
      <section className="surface">
        <div className="section-heading">
          <div>
            <h2>Couriers</h2>
            <p>Carriers used for order handoff and tracking-number generation.</p>
          </div>
          {canManage && (
            <button className="primary-button" onClick={openCreate} type="button">
              <Plus size={15} /> Add courier
            </button>
          )}
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Courier</th>
                <th>Code</th>
                <th>Tracking prefix</th>
                <th>Contact</th>
                <th>Status</th>
                {canManage && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {data.couriers.map((courier) => (
                <tr key={courier.id}>
                  <td>
                    <strong>{courier.name}</strong>
                  </td>
                  <td>{courier.code}</td>
                  <td>{courier.prefix}</td>
                  <td>{courier.contact ?? '—'}</td>
                  <td>
                    <span
                      className={`status ${courier.isDefault ? 'status-green' : courier.active ? 'status-neutral' : 'status-amber'}`}
                    >
                      {courier.isDefault ? 'Default' : courier.active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  {canManage && (
                    <td>
                      {!courier.isDefault && courier.active && (
                        <button
                          className="text-action"
                          disabled={pending !== ''}
                          onClick={() =>
                            void act(
                              `default-${courier.id}`,
                              { action: 'set-courier-default', courierId: courier.id },
                              `${courier.name} is now the default courier.`,
                            )
                          }
                          type="button"
                        >
                          Make default
                        </button>
                      )}
                      {!courier.isDefault && (
                        <button
                          className="text-action ml-2"
                          disabled={pending !== ''}
                          onClick={() =>
                            void act(
                              `active-${courier.id}`,
                              {
                                action: 'set-courier-active',
                                courierId: courier.id,
                                active: !courier.active,
                              },
                              `${courier.name} ${courier.active ? 'deactivated' : 'activated'}.`,
                            )
                          }
                          type="button"
                        >
                          {courier.active ? 'Deactivate' : 'Activate'}
                        </button>
                      )}
                      <button
                        className="text-action ml-2"
                        onClick={() => openEdit(courier)}
                        type="button"
                      >
                        Edit
                      </button>
                      {!courier.isDefault && (
                        <button
                          className="text-action ml-2"
                          disabled={pending !== ''}
                          onClick={() =>
                            void act(
                              `delete-${courier.id}`,
                              { action: 'delete-courier', courierId: courier.id },
                              `${courier.name} deleted.`,
                            )
                          }
                          type="button"
                        >
                          Delete
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
              {!data.couriers.length && (
                <tr>
                  <td colSpan={canManage ? 6 : 5}>No couriers configured yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {formOpen && (
        <FormModal
          onClose={() => setFormOpen(false)}
          subtitle={editingId ? 'Update courier details' : 'Add a new carrier'}
          title={editingId ? 'Edit courier' : 'Add courier'}
        >
          <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault()
              void save()
            }}
          >
            {error && <p className="form-error sm:col-span-2">{error}</p>}
            <label className="sm:col-span-2">
              <span className="form-label">Courier name</span>
              <input
                className="field"
                maxLength={80}
                onChange={(event) => setName(event.target.value)}
                placeholder="J&T Express"
                required
                value={name}
              />
            </label>
            {!editingId && (
              <label>
                <span className="form-label">Code</span>
                <input
                  className="field"
                  maxLength={10}
                  onChange={(event) => setCode(event.target.value)}
                  placeholder="JNT"
                  required
                  value={code}
                />
              </label>
            )}
            <label>
              <span className="form-label">Tracking prefix</span>
              <input
                className="field"
                maxLength={10}
                onChange={(event) => setPrefix(event.target.value)}
                placeholder="JNT"
                required
                value={prefix}
              />
            </label>
            <label className="sm:col-span-2">
              <span className="form-label">Contact (optional)</span>
              <input
                className="field"
                onChange={(event) => setContact(event.target.value)}
                value={contact}
              />
            </label>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <button className="secondary-button" onClick={() => setFormOpen(false)} type="button">
                Cancel
              </button>
              <button className="primary-button" disabled={pending !== ''} type="submit">
                {editingId ? 'Save changes' : 'Add courier'}
              </button>
            </div>
          </form>
        </FormModal>
      )}
    </div>
  )
}
