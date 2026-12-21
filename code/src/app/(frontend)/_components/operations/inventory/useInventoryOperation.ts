import { useState } from 'react'
import { useRouter } from 'next/navigation'

type OperationResult = {
  error?: string
  result?: { balance?: number; name?: string; product?: string; quantity?: number; sku?: string }
}

async function runOperation(body: Record<string, unknown>) {
  const response = await fetch('/api/app/operations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const result = (await response.json()) as OperationResult
  if (!response.ok) throw new Error(result.error ?? 'Unable to complete this inventory action.')
  return result.result
}

export function useInventoryOperation({ onClose, onComplete }: { onClose?: () => void; onComplete: (message: string) => void }) {
  const router = useRouter()
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  async function complete(
    body: Record<string, unknown>,
    success: (result: OperationResult['result']) => string,
  ) {
    setPending(true)
    setError('')
    try {
      const result = await runOperation(body)
      onComplete(success(result))
      router.refresh()
      onClose?.()
    } catch (operationError) {
      setError(operationError instanceof Error ? operationError.message : 'Unable to continue.')
    } finally {
      setPending(false)
    }
  }

  return { complete, error, pending, setError }
}
