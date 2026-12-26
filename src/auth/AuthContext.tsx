import { createContext, useContext, useMemo, useState, type ReactNode } from 'react'
import { setStorageUser } from '../storage/local'
import {
  activateAdmin,
  clearSession,
  findAccount,
  readSession,
  registerAccount,
  verifyAccount,
  writeSession,
  type AccountRole,
} from './accounts'

type AuthApi = {
  user: string | null
  role: AccountRole | null
  login: (username: string, password: string) => Promise<void>
  register: (username: string, password: string) => Promise<void>
  setupAdmin: (password: string) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthApi | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<string | null>(() => {
    const session = readSession()
    if (session) setStorageUser(session)
    return session
  })

  const enter = (username: string) => {
    writeSession(username)
    setStorageUser(username)
    setUser(username)
  }

  const api = useMemo<AuthApi>(
    () => ({
      user,
      role: user ? (findAccount(user)?.role ?? 'user') : null,
      async login(username, password) {
        const account = await verifyAccount(username, password)
        enter(account.username)
      },
      async register(username, password) {
        const account = await registerAccount(username, password)
        enter(account.username)
      },
      async setupAdmin(password) {
        const account = await activateAdmin(password)
        enter(account.username)
      },
      logout() {
        clearSession()
        setStorageUser('')
        setUser(null)
      },
    }),
    [user],
  )

  return <AuthContext.Provider value={api}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthApi {
  const value = useContext(AuthContext)
  if (!value) throw new Error('AuthContext missing')
  return value
}
