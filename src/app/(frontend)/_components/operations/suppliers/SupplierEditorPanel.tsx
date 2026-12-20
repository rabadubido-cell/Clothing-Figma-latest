'use client'

import { LoaderCircle, Plus, Save } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState, useEffect } from 'react'
import type { OperationsData } from '@/backend/operations/data'

import { provinces } from '@/philippine-address-data'

type SupplierRaw = {
  id: string
  name: string
  contact: string | null
  phone: string
  leadTime: number
  status: string
  province?: string | null
  city?: string | null
}

type Supplier = OperationsData['suppliers'][number] & SupplierRaw

export function SupplierEditorPanel({
  onClose,
  onComplete,
  supplier,
}: {
  onClose: () => void
  onComplete: (message: string) => void
  supplier?: Supplier
}) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  const [province, setProvince] = useState<string>('')
  const [city, setCity] = useState<string>('')
  const [cities, setCities] = useState<string[]>([])

  useEffect(() => {
    const p = provinces.find((p) => p.code === province)
    setCities(p ? p.cities.map((c) => c.name) : [])
  }, [province])

  useEffect(() => {
    if (supplier?.province) {
      setProvince(supplier.province)
      setCity(supplier.city ?? '')
      const p = provinces.find((p) => p.code === supplier.province)
      setCities(p ? p.cities.map((c) => c.name) : [])
    }
  }, [supplier?.province])

  async function submit(formData: FormData) {
    if (pending) return
    setPending(true)
    setError('')

    const prov = formData.get('province') as string
    const city = formData.get('city') as string

    if (prov && city) {
      const valid = provinces.some(
        (p) => p.code === prov && p.cities.some((c) => c.name === city)
      )
      if (!valid) {
        setError('Choose a valid city or municipality for the selected province.')
        setPending(false)
        return
      }
    }

    try {
      const response = await fetch('/api/app/operations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: supplier ? 'update-supplier' : 'create-supplier',
          supplierId: supplier?.id,
          name: formData.get('name'),
          contactPerson: formData.get('contactPerson'),
          contactDetails: formData.get('contactDetails'),
          leadTimeDays: Number(formData.get('leadTimeDays')),
          status: formData.get('status'),
          province: prov || undefined,
          city: city || undefined,
        }),
      })
      const result = (await response.json()) as {
        error?: string
        result?: { name?: string }
      }
      if (!response.ok) throw new Error(result.error ?? 'Unable to save this supplier.')
      onComplete(`${result.result?.name ?? 'Supplier'} ${supplier ? 'updated' : 'added'}.`)
      router.refresh()
      onClose()
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Unable to save this supplier.')
    } finally {
      setPending(false)
    }
  }

  return (
    <form action={submit} aria-busy={pending} className="space-y-5">
      <div>
        <h3 className="text-sm font-semibold text-slate-900">
          {supplier ? 'Supplier details' : 'New supplier'}
        </h3>
        <p className="mt-1 text-sm leading-6 text-slate-500">
          {supplier
            ? 'Changes are saved to the supplier record.'
            : 'Add a supplier record for purchasing and receiving.'}
        </p>
      </div>

      <label>
        <span className="form-label">Supplier name</span>
        <input
          className="field"
          defaultValue={supplier?.name ?? ''}
          maxLength={120}
          name="name"
          required
        />
      </label>

      <div className="grid gap-4 sm:grid-cols-2">
        <label>
          <span className="form-label">Contact person</span>
          <input
            className="field"
            defaultValue={supplier?.contact ?? ''}
            maxLength={120}
            name="contactPerson"
          />
        </label>
        <label>
          <span className="form-label">Lead time (days)</span>
          <input
            className="field"
            defaultValue={supplier?.leadTime ?? 7}
            min="0"
            name="leadTimeDays"
            required
            type="number"
          />
        </label>
      </div>

      <label>
        <span className="form-label">Contact details</span>
        <input
          className="field"
          defaultValue={supplier?.phone ?? ''}
          maxLength={200}
          name="contactDetails"
          placeholder="Phone or email"
          required
        />
      </label>

      <label>
        <span className="form-label">Province</span>
        <select
          className="field"
          defaultValue={province}
          name="province"
          onChange={(e) => {
            setProvince(e.target.value as string)
            setCity('')
          }}
        >
          <option value="">-- Province --</option>
          {provinces.map((p, index) => (
            <option key={`${p.code}-${index}`} value={p.code}>
              {p.name}
            </option>
          ))}
        </select>
      </label>

      <label>
        <span className="form-label">City / Municipality</span>
        <select
          className="field"
          defaultValue={city}
          name="city"
          onChange={(e) => setCity(e.target.value as string)}
        >
          <option value="">-- City / Municipality --</option>
          {cities.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </label>

      <label>
        <span className="form-label">Status</span>
        <select className="field" defaultValue={supplier?.status ?? 'Active'} name="status">
          <option value="Active">Active</option>
          <option value="Inactive">Inactive</option>
        </select>
      </label>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {pending && (
        <p className="form-error" role="alert">Saving…</p>
      )}

      <div className="drawer-actions">
        <button className="secondary-button" onClick={onClose} type="button">
          Cancel
        </button>
        <button className="primary-button" disabled={pending} type="submit">
          {pending ? (
            <LoaderCircle aria-hidden="true" className="animate-spin" size={16} />
          ) : supplier ? (
            <Save aria-hidden="true" size={16} />
          ) : (
            <Plus aria-hidden="true" size={16} />
          )}
          {pending ? 'Saving…' : supplier ? 'Save supplier' : 'Add supplier'}
        </button>
      </div>
    </form>
  )
}