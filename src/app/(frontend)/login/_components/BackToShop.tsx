'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ArrowLeft } from 'lucide-react'

/**
 * Links back to the same-origin page the visitor came from, falling back to the
 * storefront home for direct visits or external referrers.
 */
export function BackToShop() {
  const [target, setTarget] = useState('/')

  useEffect(() => {
    const referrer = document.referrer
    if (!referrer) return
    try {
      const url = new URL(referrer)
      if (url.origin === window.location.origin) setTarget(url.pathname + url.search)
    } catch {
      // Ignore malformed referrers and keep the fallback.
    }
  }, [])

  return (
    <Link
      className="inline-flex items-center gap-2 whitespace-nowrap text-sm font-medium text-[#2d6a56] hover:underline"
      href={target}
    >
      <ArrowLeft size={16} /> Back to shop
    </Link>
  )
}
