const ACCOUNTS_KEY = 'sci-plot-accounts'
const SESSION_KEY = 'sci-plot-session'
const ITERATIONS = 120000

export type AccountRecord = {
  username: string
  salt: string
  hash: string
  iterations: number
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

function readAccounts(): AccountRecord[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as AccountRecord[]
    return Array.isArray(parsed) ? parsed : []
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
  return readAccounts().find((account) => account.username.toLowerCase() === needle)
}

export async function registerAccount(username: string, password: string): Promise<AccountRecord> {
  const nameError = validateUsername(username)
  if (nameError) throw new Error(nameError)
  const passwordError = validatePassword(password)
  if (passwordError) throw new Error(passwordError)
  if (findAccount(username)) throw new Error('该账号已存在')
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const record: AccountRecord = {
    username: normalizeUsername(username),
    salt: bytesToBase64(salt),
    hash: await hashPassword(password, salt, ITERATIONS),
    iterations: ITERATIONS,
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
