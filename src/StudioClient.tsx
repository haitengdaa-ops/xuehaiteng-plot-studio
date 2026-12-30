'use client'

import { useEffect, useState } from 'react'
import './index.css'
import App from './App'
import { applyAppearance, readAppearance } from './theme/appearance'

export function StudioClient() {
  const [ready, setReady] = useState(false)

  useEffect(() => {
    applyAppearance(readAppearance())
    const redirected = sessionStorage.getItem('spa-redirect')
    if (redirected) {
      sessionStorage.removeItem('spa-redirect')
      const url = new URL(redirected, window.location.origin)
      window.history.replaceState(null, '', url.pathname + url.search + url.hash)
    }
    setReady(true)
  }, [])

  if (!ready) return null
  return <App />
}
