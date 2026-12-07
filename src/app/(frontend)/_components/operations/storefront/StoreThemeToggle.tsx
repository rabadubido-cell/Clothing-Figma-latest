'use client'

import { Moon, Sun } from 'lucide-react'
import { useEffect, useState } from 'react'

type Theme = 'light' | 'dark'
const THEME_KEY = 'threadline-theme'

export function StoreThemeToggle() {
  const [theme, setTheme] = useState<Theme>('light')

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(THEME_KEY)
      const nextTheme = saved === 'dark' ? 'dark' : 'light'
      setTheme(nextTheme)
      document.documentElement.dataset.storeTheme = nextTheme
    } catch (error) {
      if (!(error instanceof DOMException)) throw error
      document.documentElement.dataset.storeTheme = 'light'
    }
  }, [])

  function toggleTheme() {
    const nextTheme = theme === 'dark' ? 'light' : 'dark'
    setTheme(nextTheme)
    document.documentElement.dataset.storeTheme = nextTheme
    try {
      window.localStorage.setItem(THEME_KEY, nextTheme)
    } catch (error) {
      if (!(error instanceof DOMException)) throw error
    }
  }

  return (
    <button
      aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
      aria-pressed={theme === 'dark'}
      className="store-theme-toggle"
      onClick={toggleTheme}
      title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
      type="button"
    >
      {theme === 'dark' ? (
        <Sun aria-hidden="true" size={16} />
      ) : (
        <Moon aria-hidden="true" size={16} />
      )}
      <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
    </button>
  )
}
