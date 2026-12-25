import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from './components/AppShell'
import { ColorPage } from './pages/ColorPage'
import { HomePage } from './pages/HomePage'
import { SpecsPage } from './pages/SpecsPage'
import { StudioPage } from './pages/StudioPage'
import { TemplatesPage } from './pages/TemplatesPage'
import { StudioProvider } from './state/StudioContext'

export default function App() {
  return (
    <StudioProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/templates" element={<TemplatesPage />} />
            <Route path="/studio" element={<StudioPage />} />
            <Route path="/colors" element={<ColorPage />} />
            <Route path="/specs" element={<SpecsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </StudioProvider>
  )
}
