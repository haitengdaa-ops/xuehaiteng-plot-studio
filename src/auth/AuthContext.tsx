import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { clearUserData, flushStudioSave, hydrateUserData } from '../storage/local'
import {
  activateAdmin,
  fetchAuthStatus,
  importLocalAccount,
  loginAccount,
  logoutAccount,
  registerAccount,
  type AccountRole,
} from './accounts'
import { forgetLegacyAuth, readLegacyFont, readLegacyStudio } from './legacy'

type AuthApi = {
  user: string | null
  role: AccountRole | null
  adminReady: boolean
  canActivateAdmin: boolean
  ready: boolean
  login: (username: string, password: string, admin?: boolean) => Promise<void>
  register: (username: string, password: string) => Promise<void>
  setupAdmin: (password: string) => Promise<void>
  importAccount: (username: string, password: string) => Promise<void>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthApi | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<string | null>(null)
  const [role, setRole] = useState<AccountRole | null>(null)
  const [adminReady, setAdminReady] = useState(false)
  const [canActivateAdmin, setCanActivateAdmin] = useState(false)
  const [ready, setReady] = useState(false)
  const [bootError, setBootError] = useState('')

  const enter = async (username: string, nextRole: AccountRole) => {
    await hydrateUserData(username)
    setUser(username)
    setRole(nextRole)
  }

  useEffect(() => {
    let cancelled = false
    fetchAuthStatus()
      .then(async (status) => {
        if (cancelled) return
        if (typeof status.adminReady !== 'boolean' || typeof status.canActivateAdmin !== 'boolean') {
          throw new Error('账号服务返回的数据不完整')
        }
        setAdminReady(status.adminReady)
        setCanActivateAdmin(status.canActivateAdmin)
        if (status.user && status.role) await enter(status.user, status.role)
        if (!cancelled) setReady(true)
      })
      .catch((reason: unknown) => {
        if (cancelled) return
        setBootError(reason instanceof Error ? reason.message : '账号服务暂时不可用')
        setReady(true)
      })
    return () => {
      cancelled = true
    }
  }, [])

  const api = useMemo<AuthApi>(
    () => ({
      user,
      role,
      adminReady,
      canActivateAdmin,
      ready,
      async login(username, password, admin = false) {
        const account = await loginAccount(username, password, admin)
        await enter(account.user, account.role)
        if (account.role === 'admin') {
          setAdminReady(true)
          setCanActivateAdmin(false)
        }
      },
      async register(username, password) {
        const account = await registerAccount(username, password)
        await enter(account.user, account.role)
      },
      async setupAdmin(password) {
        const account = await activateAdmin(password)
        await enter(account.user, account.role)
        setAdminReady(true)
        setCanActivateAdmin(false)
      },
      async importAccount(username, password) {
        const account = await importLocalAccount(username, password, readLegacyStudio(username), readLegacyFont(username))
        forgetLegacyAuth()
        await enter(account.user, account.role)
      },
      async logout() {
        await flushStudioSave().catch(() => undefined)
        await logoutAccount()
        clearUserData()
        setUser(null)
        setRole(null)
      },
    }),
    [user, role, adminReady, canActivateAdmin, ready],
  )

  if (!ready) {
    return <div className="auth-screen"><p className="auth-note">正在连接账号服务…</p></div>
  }
  if (bootError && !user) {
    return (
      <div className="auth-screen">
        <div className="auth-card">
          <p className="auth-error" role="alert">{bootError}</p>
          <button type="button" className="primary auth-submit" onClick={() => window.location.reload()}>
            重试
          </button>
        </div>
      </div>
    )
  }

  return <AuthContext.Provider value={api}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthApi {
  const value = useContext(AuthContext)
  if (!value) throw new Error('AuthContext missing')
  return value
}
