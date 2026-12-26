import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth/AuthContext'
import { AppShell } from './components/AppShell'
import { ColorPage } from './pages/ColorPage'
import { AuthPage } from './pages/AuthPage'
import { ComputePage } from './pages/ComputePage'
import { HomePage } from './pages/HomePage'
import { SpecsPage } from './pages/SpecsPage'
import { StudioPage } from './pages/StudioPage'
import { TemplatesPage } from './pages/TemplatesPage'
import { StudioProvider } from './state/StudioContext'

function AppRoutes() {
  const auth = useAuth()
  if (!auth.user) {
    return (
      <Routes>
        <Route path="*" element={<AuthPage />} />
      </Routes>
    )
  }
  return (
    <StudioProvider key={auth.user} username={auth.user}>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/templates" element={<TemplatesPage />} />
          <Route path="/studio" element={<StudioPage />} />
          <Route path="/compute" element={<ComputePage />} />
          <Route path="/colors" element={<ColorPage />} />
          <Route path="/specs" element={<SpecsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </StudioProvider>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  )
}
