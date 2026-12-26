import { normalizeTemplateId } from '../data/templates'
import { normalizeStyle } from '../theme/presets'
import type { CustomPalette, ProjectSnapshot } from '../types'

const KEY = 'xuehaiteng-plot-studio-v1'

export type StudioStore = {
  projects: ProjectSnapshot[]
  palettes: CustomPalette[]
  current: ProjectSnapshot | null
}

const EMPTY: StudioStore = { projects: [], palettes: [], current: null }

let activeUser = ''

export function setStorageUser(username: string) {
  activeUser = username
}

function storageKey() {
  return activeUser ? `${KEY}:${activeUser}` : KEY
}

function migrateProject(project: ProjectSnapshot | null): ProjectSnapshot | null {
  if (!project) return null
  return {
    ...project,
    templateId: normalizeTemplateId(project.templateId),
    style: normalizeStyle(project.style),
  }
}

function readStore(key: string): StudioStore {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return EMPTY
    const parsed = JSON.parse(raw) as StudioStore
    return {
      projects: Array.isArray(parsed.projects) ? parsed.projects.map((project) => migrateProject(project)!).filter(Boolean) : [],
      palettes: Array.isArray(parsed.palettes) ? parsed.palettes : [],
      current: migrateProject(parsed.current ?? null),
    }
  } catch {
    return EMPTY
  }
}

export function loadStore(): StudioStore {
  const current = readStore(storageKey())
  if (activeUser && !current.current && current.projects.length === 0 && current.palettes.length === 0) {
    const legacy = readStore(KEY)
    if (legacy.current || legacy.projects.length || legacy.palettes.length) {
      saveStore(legacy)
      localStorage.removeItem(KEY)
      return legacy
    }
  }
  return current
}

export function saveStore(store: StudioStore) {
  localStorage.setItem(storageKey(), JSON.stringify(store))
}

export function upsertProject(store: StudioStore, project: ProjectSnapshot): StudioStore {
  const projects = [project, ...store.projects.filter((item) => item.id !== project.id)].slice(0, 12)
  return { ...store, projects, current: project }
}

export function clearStore(): StudioStore {
  localStorage.removeItem(storageKey())
  return EMPTY
}
