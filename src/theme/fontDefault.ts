import { clearCachedFontDefault, loadCachedFontDefault, saveCachedFontDefault } from '../storage/local'
import { clampFontSize } from './fonts'

export type FontDefault = {
  fontFamily: string
  fontSize: number
}

export function loadFontDefault(username: string): FontDefault | null {
  if (!username) return null
  const saved = loadCachedFontDefault()
  if (!saved?.fontFamily || !Number.isFinite(saved.fontSize)) return null
  return { fontFamily: saved.fontFamily, fontSize: clampFontSize(saved.fontSize) }
}

export function saveFontDefault(username: string, value: FontDefault) {
  if (!username) return
  saveCachedFontDefault({ fontFamily: value.fontFamily, fontSize: clampFontSize(value.fontSize) })
}

export function clearFontDefault(username: string) {
  if (!username) return
  clearCachedFontDefault()
}
