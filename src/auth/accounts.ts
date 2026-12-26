const ACCOUNTS_KEY = 'sci-plot-accounts'
const SESSION_KEY = 'sci-plot-session'
const ITERATIONS = 120000
const STORE_PREFIX = 'xuehaiteng-plot-studio-v1:'
const FONT_PREFIX = 'sci-plot-font-default:'

export type AccountRole = 'admin' | 'user'

export type AccountRecord = {
  username: string
  salt: string
  hash: string
  iterations: number
  role: AccountRole
  createdAt: number
  builtIn?: boolean
}

const BUILTIN_ADMIN: AccountRecord = {
  username: 'xht1204',
  salt: 'j5X+heVu0cP93bEG5ziXfg==',
  hash: 'btSnQ0yWNUMrdFaPRvlmVii0vzkVD1jAH7EPNjDYdoU=',
  iterations: ITERATIONS,
  role: 'admin',
  createdAt: 0,
  builtIn: true,
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte)
  })
  return btoa(binary)
}

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  return bytes
}

function isReservedUsername(username: string): boolean {
  return normalizeUsername(username).toLowerCase() === BUILTIN_ADMIN.username
}

function normalizeRecord(account: AccountRecord): AccountRecord {
  return {
    ...account,
    role: account.role === 'admin' ? 'admin' : 'user',
    createdAt: Number.isFinite(account.createdAt) ? account.createdAt : 0,
  }
}

function readAccounts(): AccountRecord[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as AccountRecord[]
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((account) => account?.username && !isReservedUsername(account.username))
      .map((account) => normalizeRecord({ ...account, role: 'user' }))
  } catch {
    return []
  }
}

function writeAccounts(accounts: AccountRecord[]) {
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts))
}

async function hashPassword(password: string, salt: Uint8Array, iterations: number): Promise<string> {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations },
    material,
    256,
  )
  return bytesToBase64(new Uint8Array(bits))
}

function safeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) return false
  let diff = 0
  for (let index = 0; index < left.length; index += 1) diff |= left.charCodeAt(index) ^ right.charCodeAt(index)
  return diff === 0
}

export function normalizeUsername(username: string): string {
  return username.trim()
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

export function findAccount(username: string): AccountRecord | undefined {
  const needle = normalizeUsername(username).toLowerCase()
  if (needle === BUILTIN_ADMIN.username) return BUILTIN_ADMIN
  return readAccounts().find((account) => account.username.toLowerCase() === needle)
}

export function listAccounts(): AccountRecord[] {
  return [BUILTIN_ADMIN, ...readAccounts()]
}

export function projectCountFor(username: string): number {
  try {
    const raw = localStorage.getItem(`${STORE_PREFIX}${username}`)
    if (!raw) return 0
    const parsed = JSON.parse(raw) as { projects?: unknown[] }
    return Array.isArray(parsed.projects) ? parsed.projects.length : 0
  } catch {
    return 0
  }
}

export async function registerAccount(username: string, password: string): Promise<AccountRecord> {
  const nameError = validateUsername(username)
  if (nameError) throw new Error(nameError)
  const passwordError = validatePassword(password)
  if (passwordError) throw new Error(passwordError)
  if (isReservedUsername(username)) throw new Error('该账号已保留，不能注册')
  if (findAccount(username)) throw new Error('该账号已存在')
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const record: AccountRecord = {
    username: normalizeUsername(username),
    salt: bytesToBase64(salt),
    hash: await hashPassword(password, salt, ITERATIONS),
    iterations: ITERATIONS,
    role: 'user',
    createdAt: Date.now(),
  }
  writeAccounts([...readAccounts(), record])
  return record
}

export async function verifyAccount(username: string, password: string): Promise<AccountRecord> {
  const account = findAccount(username)
  if (!account) throw new Error('账号不存在')
  const hash = await hashPassword(password, base64ToBytes(account.salt), account.iterations || ITERATIONS)
  if (!safeEqual(hash, account.hash)) throw new Error('密码不正确')
  return account
}

export function deleteAccount(username: string) {
  const account = findAccount(username)
  if (!account) throw new Error('账号不存在')
  if (account.builtIn || account.role === 'admin') throw new Error('不能删除管理员账号')
  writeAccounts(readAccounts().filter((item) => item.username.toLowerCase() !== account.username.toLowerCase()))
  localStorage.removeItem(`${STORE_PREFIX}${account.username}`)
  localStorage.removeItem(`${FONT_PREFIX}${account.username}`)
}

export function readSession(): string | null {
  try {
    const username = localStorage.getItem(SESSION_KEY)
    if (!username) return null
    return findAccount(username)?.username ?? null
  } catch {
    return null
  }
}

export function writeSession(username: string) {
  localStorage.setItem(SESSION_KEY, username)
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY)
}
