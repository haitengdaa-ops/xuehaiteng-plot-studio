import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { applyAppearance, readAppearance } from './theme/appearance'

applyAppearance(readAppearance())

const redirected = sessionStorage.getItem('spa-redirect')
if (redirected) {
  sessionStorage.removeItem('spa-redirect')
  const url = new URL(redirected, window.location.origin)
  window.history.replaceState(null, '', url.pathname + url.search + url.hash)
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
