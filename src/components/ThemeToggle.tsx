import { useEffect, useState } from 'react'
import { Moon, Sun } from 'lucide-react'
import { applyAppearance, readAppearance, type Appearance } from '../theme/appearance'

export function ThemeToggle() {
  const [theme, setTheme] = useState<Appearance>(() => readAppearance())

  useEffect(() => {
    applyAppearance(theme)
  }, [theme])

  const next = theme === 'dark' ? 'light' : 'dark'

  return (
    <button
      type="button"
      className="theme-toggle"
      data-testid="theme-toggle"
      aria-label={theme === 'dark' ? '切换到浅色' : '切换到深色'}
      onClick={() => setTheme(next)}
    >
      {theme === 'dark' ? <Moon size={14} /> : <Sun size={14} />}
      {theme === 'dark' ? '深色' : '浅色'}
    </button>
  )
}
