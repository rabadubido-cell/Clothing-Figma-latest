import { useState } from 'react'
import { useRouter } from 'next/navigation'

async function runOperation(body: Record<string, unknown>) {
  const response = await fetch('/api/app/operations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const result = (await response.json()) as {
    error?: string
    result?: { name?: string; sku?: string; openingStock?: number }
  }
  if (!response.ok) throw new Error(result.error ?? 'Unable to save this catalog item.')
  return result.result
}

export function useCatalogOperation({ onClose, onComplete }: { onClose: () => void; onComplete: (message: string) => void }) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function save(body: Record<string, unknown>, success: (result: Awaited<ReturnType<typeof runOperation>>) => string) {
    setPending(true)
    setError('')
    try {
      const result = await runOperation(body)
      onComplete(success(result))
      router.refresh()
      onClose()
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Unable to save this item.')
    } finally {
      setPending(false)
    }
  }
  return { error, pending, save }
}
