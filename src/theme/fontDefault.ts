import { clampFontSize } from './fonts'

export type FontDefault = {
  fontFamily: string
  fontSize: number
}

function keyFor(username: string) {
  return `sci-plot-font-default:${username}`
}

export function loadFontDefault(username: string): FontDefault | null {
  if (!username) return null
  try {
    const raw = localStorage.getItem(keyFor(username))
    if (!raw) return null
    const parsed = JSON.parse(raw) as FontDefault
    if (!parsed?.fontFamily || !Number.isFinite(parsed.fontSize)) return null
    return { fontFamily: parsed.fontFamily, fontSize: clampFontSize(parsed.fontSize) }
  } catch {
    return null
  }
}

export function saveFontDefault(username: string, value: FontDefault) {
  localStorage.setItem(
    keyFor(username),
    JSON.stringify({ fontFamily: value.fontFamily, fontSize: clampFontSize(value.fontSize) }),
  )
}

export function clearFontDefault(username: string) {
  localStorage.removeItem(keyFor(username))
}
