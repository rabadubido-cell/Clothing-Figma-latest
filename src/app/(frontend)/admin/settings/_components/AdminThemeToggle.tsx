'use client'

import { useEffect, useState } from 'react'

type Theme = 'light' | 'dark'

export function AdminThemeToggle() {
  const [theme, setTheme] = useState<Theme>('light')

  useEffect(() => {
    const fromCookie = document.cookie.match(/threadline-theme=(dark|light)/)?.[1]
    const stored = window.localStorage.getItem('threadline-theme')
    setTheme((fromCookie ?? stored ?? 'light') as Theme)
  }, [])

  function apply(next: Theme) {
    setTheme(next)
    try {
      window.localStorage.setItem('threadline-theme', next)
    } catch {
      // ignore storage failures
    }
    document.cookie = `threadline-theme=${next}; path=/; max-age=31536000; samesite=lax`
  }

  return (
    <div className="flex gap-2">
      {(['light', 'dark'] as const).map((option) => (
        <button
          aria-pressed={theme === option}
          className={theme === option ? 'primary-button' : 'secondary-button'}
          key={option}
          onClick={() => apply(option)}
          type="button"
        >
          {option === 'light' ? 'Light' : 'Dark'}
        </button>
      ))}
    </div>
  )
}
