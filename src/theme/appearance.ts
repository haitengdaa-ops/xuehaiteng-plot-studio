export type Appearance = 'dark' | 'light'

export const APPEARANCE_KEY = 'sci-plot-theme'

export function readAppearance(): Appearance {
  try {
    const stored = localStorage.getItem(APPEARANCE_KEY)
    if (stored === 'light' || stored === 'dark') return stored
  } catch {
    // localStorage may be unavailable in restricted contexts
  }
  return 'dark'
}

export function applyAppearance(theme: Appearance) {
  document.documentElement.setAttribute('data-theme', theme)
  document.documentElement.style.colorScheme = theme
  try {
    localStorage.setItem(APPEARANCE_KEY, theme)
  } catch {
    // ignore persistence failures
  }
}
