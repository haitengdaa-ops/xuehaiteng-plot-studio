const ACCOUNTS_KEY = 'sci-plot-accounts'
const ADMIN_KEY = 'sci-plot-admin'
const SESSION_KEY = 'sci-plot-session'
const SESSIONS_KEY = 'sci-plot-sessions'
const STORE_PREFIX = 'xuehaiteng-plot-studio-v1:'
const FONT_PREFIX = 'sci-plot-font-default:'
const ADMIN_USERNAME = 'xht1204'

export type LegacyAccountOffer = {
  usernames: string[]
  hasLocalAdmin: boolean
}

function readJson(key: string): unknown {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function readLegacyOffer(): LegacyAccountOffer {
  const parsed = readJson(ACCOUNTS_KEY)
  const usernames = Array.isArray(parsed)
    ? parsed
        .map((item) => (item && typeof item === 'object' && 'username' in item ? String((item as { username: unknown }).username) : ''))
        .map((name) => name.trim())
        .filter((name) => name && name.toLowerCase() !== ADMIN_USERNAME)
    : []
  return {
    usernames: [...new Set(usernames)],
    hasLocalAdmin: Boolean(localStorage.getItem(ADMIN_KEY)),
  }
}

export function readLegacyStudio(username: string): unknown {
  return readJson(`${STORE_PREFIX}${username}`) ?? readJson('xuehaiteng-plot-studio-v1')
}

export function readLegacyFont(username: string): unknown {
  return readJson(`${FONT_PREFIX}${username}`)
}

export function forgetLegacyAuth() {
  localStorage.removeItem(ACCOUNTS_KEY)
  localStorage.removeItem(ADMIN_KEY)
  localStorage.removeItem(SESSION_KEY)
  localStorage.removeItem(SESSIONS_KEY)
}
