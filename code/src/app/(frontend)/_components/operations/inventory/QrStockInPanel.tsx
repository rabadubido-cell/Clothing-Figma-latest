import { useMemo, useRef, useState } from 'react'
import { Camera, PackagePlus, CheckCircle2, LoaderCircle } from 'lucide-react'
import { parseInventoryQr } from '@/domain/inventory/qr-stock'
import { useInventoryOperation } from './useInventoryOperation'

export function QrStockInPanel({ onClose, onComplete }: { onClose?: () => void; onComplete: (message: string) => void }) {
  const { complete, error, pending, setError } = useInventoryOperation({ onClose, onComplete })
  const [reference] = useState(`STOCK-${new Date().toISOString().slice(0, 10)}`)
  const [qrValue, setQrValue] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)
  const qrPreview = useMemo(() => {
    if (!qrValue.trim()) return null
    try {
      return { data: parseInventoryQr(qrValue), error: '' }
    } catch (qrError) {
      return {
        data: null,
        error: qrError instanceof Error ? qrError.message : 'Unable to read this QR code.',
      }
    }
  }, [qrValue])
  async function readQrImage(file: File) {
    setError('')
    if (!('BarcodeDetector' in window)) {
      setError('Camera QR detection is not supported in this browser. Paste the QR text below.')
      return
    }
    try {
      const bitmap = await createImageBitmap(file)
      const Detector = window.BarcodeDetector as new (options: { formats: string[] }) => {
        detect: (image: ImageBitmap) => Promise<Array<{ rawValue: string }>>
      }
      const detector = new Detector({ formats: ['qr_code'] })
      const codes = await detector.detect(bitmap)
      bitmap.close()
      if (!codes[0]?.rawValue) throw new Error('No QR code was found in that image.')
      setQrValue(codes[0].rawValue)
    } catch (scanError) {
      setError(scanError instanceof Error ? scanError.message : 'Unable to scan this QR image.')
    }
  }
  return (
    <div className="mx-auto w-full max-w-md">
      <div className="scanner-viewfinder">
        <Camera size={48} />
        <p>Scan a product box QR</p>
        <small>QR must include product, variant, quantity, and size.</small>
      </div>
      <input
        accept="image/*"
        capture="environment"
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) void readQrImage(file)
        }}
        ref={fileInputRef}
        type="file"
      />
      <button
        className="secondary-button mt-4 w-full justify-center"
        onClick={() => fileInputRef.current?.click()}
        type="button"
      >
        <Camera size={16} /> Open camera
      </button>
      <label className="form-label mt-5" htmlFor="qr-payload">
        QR contents
      </label>
      <textarea
        className="field min-h-28 py-3 font-mono text-xs"
        id="qr-payload"
        onChange={(event) => setQrValue(event.target.value)}
        placeholder='{"product":"Everyday Ribbed Tee","variant":"ERT-M-BLK","quantity":12,"size":"M"}'
        value={qrValue}
      />
      {qrPreview?.data && (
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          <div className="flex items-center gap-2 font-semibold">
            <CheckCircle2 size={17} /> QR ready
          </div>
          <p className="mt-2">
            {qrPreview.data.product} · {qrPreview.data.variant} · {qrPreview.data.size} ·{' '}
            {qrPreview.data.quantity} units
          </p>
        </div>
      )}
      {(error || qrPreview?.error) && <p className="form-error">{error || qrPreview?.error}</p>}
      <div className="drawer-actions">
        {onClose && (
          <button className="secondary-button" onClick={onClose} type="button">
            Cancel
          </button>
        )}
        <button
          className="primary-button"
          disabled={pending || !qrPreview?.data}
          onClick={() =>
            complete(
              { action: 'qr-stock-in', qrPayload: qrValue, reference },
              (result) =>
                `${result?.quantity} units added to ${result?.sku}. New balance: ${result?.balance}.`,
            )
          }
          type="button"
        >
          {pending ? (
            <LoaderCircle className="animate-spin" size={16} />
          ) : (
            <PackagePlus size={16} />
          )}
          Add scanned stock
        </button>
      </div>
    </div>
  )
}

declare global {
  interface Window {
    BarcodeDetector?: unknown
  }
}
