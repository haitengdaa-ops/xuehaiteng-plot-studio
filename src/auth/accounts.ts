export const ADMIN_USERNAME = 'xht1204'

export type AccountRole = 'admin' | 'user'

export type AccountSummary = {
  username: string
  role: AccountRole
  createdAt: number
  projectCount: number
}

export type AuthStatus = {
  adminReady: boolean
  canActivateAdmin: boolean
  user: string | null
  role: AccountRole | null
}

export function normalizeUsername(username: string): string {
  return username.trim()
}

export function isReservedUsername(username: string): boolean {
  return normalizeUsername(username).toLowerCase() === ADMIN_USERNAME
}

export function validateUsername(username: string): string | null {
  const value = normalizeUsername(username)
  if (!value) return '请输入账号'
  if (value.length < 3 || value.length > 24) return '账号长度需为 3–24 个字符'
  if (/\s/.test(value)) return '账号不能包含空格'
  return null
}

export function validatePassword(password: string): string | null {
  if (!password) return '请输入密码'
  if (password.length < 6) return '密码至少 6 位'
  return null
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    credentials: 'same-origin',
    ...init,
    headers: {
      ...(init?.body ? { 'content-type': 'application/json' } : {}),
      ...init?.headers,
    },
  })
  const payload = (await response.json().catch(() => ({}))) as { error?: string } & T
  if (!response.ok) throw new Error(payload.error || '请求失败')
  return payload
}

export function fetchAuthStatus(): Promise<AuthStatus> {
  return api<AuthStatus>('/api/auth/status')
}

export function loginAccount(username: string, password: string, admin = false): Promise<{ user: string; role: AccountRole }> {
  return api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password, admin }),
  })
}

export function registerAccount(username: string, password: string): Promise<{ user: string; role: AccountRole }> {
  return api('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  })
}

export function activateAdmin(password: string): Promise<{ user: string; role: AccountRole }> {
  return api('/api/auth/activate', {
    method: 'POST',
    body: JSON.stringify({ password }),
  })
}

export function logoutAccount(): Promise<{ ok: boolean }> {
  return api('/api/auth/logout', { method: 'POST' })
}

export function importLocalAccount(
  username: string,
  password: string,
  studio: unknown,
  fontDefault: unknown,
): Promise<{ user: string; role: AccountRole }> {
  return api('/api/auth/import', {
    method: 'POST',
    body: JSON.stringify({ username, password, studio, fontDefault }),
  })
}

export async function listAccounts(): Promise<AccountSummary[]> {
  const payload = await api<{ accounts: AccountSummary[] }>('/api/auth/accounts')
  return payload.accounts
}

export function deleteAccount(username: string): Promise<{ ok: boolean }> {
  return api(`/api/auth/accounts?username=${encodeURIComponent(username)}`, { method: 'DELETE' })
}
