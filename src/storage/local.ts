import type { CustomPalette, ProjectSnapshot } from '../types'

const KEY = 'xuehaiteng-plot-studio-v1'

export type StudioStore = {
  projects: ProjectSnapshot[]
  palettes: CustomPalette[]
  current: ProjectSnapshot | null
}

const EMPTY: StudioStore = { projects: [], palettes: [], current: null }

export function loadStore(): StudioStore {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return EMPTY
    const parsed = JSON.parse(raw) as StudioStore
    return {
      projects: Array.isArray(parsed.projects) ? parsed.projects : [],
      palettes: Array.isArray(parsed.palettes) ? parsed.palettes : [],
      current: parsed.current ?? null,
    }
  } catch {
    return EMPTY
  }
}

export function saveStore(store: StudioStore) {
  localStorage.setItem(KEY, JSON.stringify(store))
}

export function upsertProject(store: StudioStore, project: ProjectSnapshot): StudioStore {
  const projects = [project, ...store.projects.filter((item) => item.id !== project.id)].slice(0, 12)
  return { ...store, projects, current: project }
}

export function clearStore(): StudioStore {
  localStorage.removeItem(KEY)
  return EMPTY
}
