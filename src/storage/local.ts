import { normalizeTemplateId } from '../data/templates'
import { normalizeStyle } from '../theme/presets'
import type { CustomPalette, ProjectSnapshot } from '../types'
import type { FontDefault } from '../theme/fontDefault'

const KEY = 'xuehaiteng-plot-studio-v1'

export type StudioStore = {
  projects: ProjectSnapshot[]
  palettes: CustomPalette[]
  current: ProjectSnapshot | null
}

const EMPTY: StudioStore = { projects: [], palettes: [], current: null }

let activeUser = ''
let memoryStore: StudioStore = EMPTY
let memoryFont: FontDefault | null = null
let saveTimer: number | null = null

export function setStorageUser(username: string) {
  activeUser = username
}

function migrateProject(project: ProjectSnapshot | null): ProjectSnapshot | null {
  if (!project) return null
  return {
    ...project,
    templateId: normalizeTemplateId(project.templateId),
    style: normalizeStyle(project.style),
  }
}

function normalizeStore(parsed: Partial<StudioStore> | null | undefined): StudioStore {
  if (!parsed) return EMPTY
  return {
    projects: Array.isArray(parsed.projects) ? parsed.projects.map((project) => migrateProject(project)!).filter(Boolean) : [],
    palettes: Array.isArray(parsed.palettes) ? parsed.palettes : [],
    current: migrateProject(parsed.current ?? null),
  }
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

export async function hydrateUserData(username: string) {
  activeUser = username
  const [studio, font] = await Promise.all([
    api<StudioStore>('/api/studio'),
    api<{ fontDefault: FontDefault | null }>('/api/settings/font'),
  ])
  memoryStore = normalizeStore(studio)
  memoryFont = font.fontDefault
}

export function clearUserData() {
  activeUser = ''
  memoryStore = EMPTY
  memoryFont = null
  if (saveTimer !== null) {
    window.clearTimeout(saveTimer)
    saveTimer = null
  }
}

export function loadStore(): StudioStore {
  return memoryStore
}

function scheduleStudioSave() {
  if (!activeUser) return
  if (saveTimer !== null) window.clearTimeout(saveTimer)
  const snapshot = memoryStore
  saveTimer = window.setTimeout(() => {
    saveTimer = null
    void api('/api/studio', { method: 'PUT', body: JSON.stringify(snapshot) }).catch(() => undefined)
  }, 350)
}

export function saveStore(store: StudioStore) {
  memoryStore = store
  scheduleStudioSave()
}

export async function flushStudioSave() {
  if (saveTimer !== null) {
    window.clearTimeout(saveTimer)
    saveTimer = null
  }
  if (!activeUser) return
  await api('/api/studio', { method: 'PUT', body: JSON.stringify(memoryStore) })
}

export function upsertProject(store: StudioStore, project: ProjectSnapshot): StudioStore {
  const projects = [project, ...store.projects.filter((item) => item.id !== project.id)].slice(0, 12)
  return { ...store, projects, current: project }
}

export function clearStore(): StudioStore {
  memoryStore = EMPTY
  scheduleStudioSave()
  return EMPTY
}

export function loadCachedFontDefault(): FontDefault | null {
  return memoryFont
}

export function saveCachedFontDefault(value: FontDefault) {
  memoryFont = value
  void api('/api/settings/font', { method: 'PUT', body: JSON.stringify(value) }).catch(() => undefined)
}

export function clearCachedFontDefault() {
  memoryFont = null
  void api('/api/settings/font', { method: 'DELETE' }).catch(() => undefined)
}

export function legacyStudioKey(username: string) {
  return `${KEY}:${username}`
}
