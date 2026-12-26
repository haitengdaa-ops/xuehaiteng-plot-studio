const ACCOUNTS_KEY = 'sci-plot-accounts'
const ADMIN_KEY = 'sci-plot-admin'
const SESSION_KEY = 'sci-plot-session'
const SESSIONS_KEY = 'sci-plot-sessions'
const ITERATIONS = 120000
const STORE_PREFIX = 'xuehaiteng-plot-studio-v1:'
const FONT_PREFIX = 'sci-plot-font-default:'

export const ADMIN_USERNAME = 'xht1204'

export type AccountRole = 'admin' | 'user'

export type AccountRecord = {
  username: string
  salt: string
  hash: string
  iterations: number
  role: AccountRole
  createdAt: number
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

export function isReservedUsername(username: string): boolean {
  return normalizeUsername(username).toLowerCase() === ADMIN_USERNAME
}

function normalizeRecord(account: AccountRecord): AccountRecord {
  return {
    ...account,
    role: 'user',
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
      .filter((account) => account?.username && account?.salt && account?.hash && !isReservedUsername(account.username))
      .map((account) => normalizeRecord(account))
  } catch {
    return []
  }
}

function writeAccounts(accounts: AccountRecord[]) {
  localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts))
}

function readAdmin(): AccountRecord | null {
  try {
    const raw = localStorage.getItem(ADMIN_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as AccountRecord
    if (!parsed?.salt || !parsed?.hash) return null
    return {
      username: ADMIN_USERNAME,
      salt: parsed.salt,
      hash: parsed.hash,
      iterations: Number.isFinite(parsed.iterations) ? parsed.iterations : ITERATIONS,
      role: 'admin',
      createdAt: Number.isFinite(parsed.createdAt) ? parsed.createdAt : 0,
    }
  } catch {
    return null
  }
}

function writeAdmin(account: AccountRecord) {
  localStorage.setItem(ADMIN_KEY, JSON.stringify(account))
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

export function isAdminReady(): boolean {
  return readAdmin() !== null
}

export function findAccount(username: string): AccountRecord | undefined {
  const needle = normalizeUsername(username).toLowerCase()
  if (needle === ADMIN_USERNAME) return readAdmin() ?? undefined
  return readAccounts().find((account) => account.username.toLowerCase() === needle)
}

export type AccountSummary = {
  username: string
  role: AccountRole
  createdAt: number
}

export function listAccounts(): AccountSummary[] {
  const admin = readAdmin()
  const records = admin ? [admin, ...readAccounts()] : readAccounts()
  return records.map((account) => ({
    username: account.username,
    role: account.role,
    createdAt: account.createdAt,
  }))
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

export async function activateAdmin(password: string): Promise<AccountRecord> {
  const passwordError = validatePassword(password)
  if (passwordError) throw new Error(passwordError)
  if (readAdmin()) throw new Error('管理员账号已激活')
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const record: AccountRecord = {
    username: ADMIN_USERNAME,
    salt: bytesToBase64(salt),
    hash: await hashPassword(password, salt, ITERATIONS),
    iterations: ITERATIONS,
    role: 'admin',
    createdAt: Date.now(),
  }
  writeAdmin(record)
  return record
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
  const actorName = readSession()
  const actor = actorName ? findAccount(actorName) : undefined
  if (!actor || actor.role !== 'admin') throw new Error('只有管理员可以删除账号')
  const account = findAccount(username)
  if (!account) throw new Error('账号不存在')
  if (account.role === 'admin' || isReservedUsername(account.username)) throw new Error('不能删除管理员账号')
  writeAccounts(readAccounts().filter((item) => item.username.toLowerCase() !== account.username.toLowerCase()))
  localStorage.removeItem(`${STORE_PREFIX}${account.username}`)
  localStorage.removeItem(`${FONT_PREFIX}${account.username}`)
  dropSessionsFor(account.username)
}

type SessionRecord = {
  token: string
  username: string
}

function readSessions(): SessionRecord[] {
  try {
    const raw = localStorage.getItem(SESSIONS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as SessionRecord[]
    return Array.isArray(parsed) ? parsed.filter((item) => item?.token && item?.username) : []
  } catch {
    return []
  }
}

function writeSessions(sessions: SessionRecord[]) {
  localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions.slice(-20)))
}

function dropSessionsFor(username: string) {
  const needle = username.toLowerCase()
  writeSessions(readSessions().filter((item) => item.username.toLowerCase() !== needle))
  const current = readCurrentSession()
  if (current?.username.toLowerCase() === needle) localStorage.removeItem(SESSION_KEY)
}

function readCurrentSession(): SessionRecord | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as SessionRecord
    if (!parsed?.token || !parsed?.username) return null
    return parsed
  } catch {
    return null
  }
}

export function readSession(): string | null {
  const current = readCurrentSession()
  if (!current) return null
  const issued = readSessions().some(
    (item) => item.token === current.token && item.username.toLowerCase() === current.username.toLowerCase(),
  )
  if (!issued) return null
  return findAccount(current.username)?.username ?? null
}

export function writeSession(username: string) {
  const account = findAccount(username)
  if (!account) return
  const token = bytesToBase64(crypto.getRandomValues(new Uint8Array(24)))
  const record = { token, username: account.username }
  writeSessions([...readSessions().filter((item) => item.username.toLowerCase() !== account.username.toLowerCase()), record])
  localStorage.setItem(SESSION_KEY, JSON.stringify(record))
}

export function clearSession() {
  const current = readCurrentSession()
  if (current) writeSessions(readSessions().filter((item) => item.token !== current.token))
  localStorage.removeItem(SESSION_KEY)
}
