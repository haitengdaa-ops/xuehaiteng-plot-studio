import type { FigureStyle, StylePresetId } from '../types'

export const FONT_SIZE_MIN = 9
export const FONT_SIZE_MAX = 22

export const FONT_FAMILIES = [
  {
    id: 'songti-times',
    name: '宋体 + Times',
    value: '"Times New Roman", "Songti SC", "SimSun", serif',
  },
  {
    id: 'heiti-arial',
    name: '黑体 + Arial',
    value: 'Arial, "PingFang SC", "Microsoft YaHei", "SimHei", sans-serif',
  },
  {
    id: 'times',
    name: 'Times New Roman',
    value: '"Times New Roman", Georgia, serif',
  },
  {
    id: 'arial',
    name: 'Arial / Helvetica',
    value: 'Arial, Helvetica, sans-serif',
  },
  {
    id: 'yahei',
    name: '微软雅黑 / 苹方',
    value: '"PingFang SC", "Microsoft YaHei", sans-serif',
  },
  {
    id: 'kaiti',
    name: '楷体 / 仿宋',
    value: '"Kaiti SC", "KaiTi", "FangSong", serif',
  },
] as const

export const FONT_SIZE_PRESETS = [
  { id: 'small', name: '小 10', size: 10 },
  { id: 'normal', name: '标准 12', size: 12 },
  { id: 'large', name: '大 15', size: 15 },
] as const

export const PRESET_FONTS: Record<StylePresetId, { fontFamily: string; fontSize: number }> = {
  nature: { fontFamily: FONT_FAMILIES[1].value, fontSize: 10 },
  science: { fontFamily: FONT_FAMILIES[1].value, fontSize: 10 },
  ieee: { fontFamily: FONT_FAMILIES[2].value, fontSize: 10 },
  cncore: { fontFamily: FONT_FAMILIES[0].value, fontSize: 12 },
}

export function clampFontSize(size: number): number {
  if (!Number.isFinite(size)) return 12
  return Math.min(FONT_SIZE_MAX, Math.max(FONT_SIZE_MIN, Math.round(size)))
}

export function titleSizeOf(fontSize: number): number {
  return clampFontSize(fontSize) + 3
}

export function withFontSize(style: FigureStyle, fontSize: number): FigureStyle {
  const next = clampFontSize(fontSize)
  return { ...style, fontSize: next, titleSize: titleSizeOf(next) }
}

export function matplotlibFontSetup(style: FigureStyle): string {
  const family = style.fontFamily
  const serif = family.includes('Times') || family.includes('Songti') || family.includes('SimSun') || family.includes('KaiTi') || family.includes('Kaiti') || family.includes('FangSong') || family.includes('serif')
  const sans = family.includes('Arial') || family.includes('Helvetica') || family.includes('PingFang') || family.includes('YaHei') || family.includes('SimHei')
  const generic = serif && !sans ? 'serif' : serif && family.includes('Times') ? 'serif' : 'sans-serif'
  return `plt.rcParams.update({
    "font.family": ${JSON.stringify(generic)},
    "font.serif": ["Times New Roman", "Songti SC", "SimSun", "STSong", "KaiTi", "FangSong", "Noto Serif CJK SC"],
    "font.sans-serif": ["Arial", "Helvetica", "PingFang SC", "Microsoft YaHei", "SimHei", "Noto Sans CJK SC"],
    "font.size": ${style.fontSize},
    "axes.titlesize": ${style.titleSize},
    "axes.labelsize": ${style.fontSize + 1},
    "xtick.labelsize": ${style.fontSize},
    "ytick.labelsize": ${style.fontSize},
    "legend.fontsize": ${Math.max(8, style.fontSize - 1)},
})`
}
