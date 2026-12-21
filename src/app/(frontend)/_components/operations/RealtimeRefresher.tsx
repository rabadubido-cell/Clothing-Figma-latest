'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@supabase/supabase-js'

// Tables whose changes should refresh the current operations view.
const TABLES = [
  'inventory',
  'inventory_transactions',
  'sales',
  'sale_items',
  'customer_orders',
  'customer_order_items',
  'customer_return_requests',
  'customer_return_items',
  'purchase_orders',
  'purchase_order_items',
  'warehouse_transfers',
  'operations_notifications',
]

/**
 * Subscribes to Supabase Realtime Postgres changes and re-renders the current
 * server view so orders, stock and notifications update without a manual reload.
 */
export function RealtimeRefresher({
  supabaseUrl,
  supabaseKey,
}: {
  supabaseUrl: string
  supabaseKey: string
}) {
  const router = useRouter()

  useEffect(() => {
    const supabase = createClient(supabaseUrl, supabaseKey)
    let timer: ReturnType<typeof setTimeout> | undefined
    const scheduleRefresh = () => {
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => router.refresh(), 400)
    }

    const channel = supabase.channel('operations-realtime')
    for (const table of TABLES) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, scheduleRefresh)
    }
    channel.subscribe()

    return () => {
      if (timer) clearTimeout(timer)
      void supabase.removeChannel(channel)
    }
  }, [supabaseUrl, supabaseKey, router])

  return null
}
