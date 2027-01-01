import type { FigureStyle, StylePresetId } from '../types'

export const FONT_SIZE_MIN = 9
export const FONT_SIZE_MAX = 22

export const DEFAULT_FIGURE_FONT = '"Times New Roman", "Songti SC", "SimSun", "STSong", "Noto Serif CJK SC", "Liberation Serif", serif'

export const FONT_FAMILIES = [
  {
    id: 'songti-times',
    name: '宋体 + Times',
    value: DEFAULT_FIGURE_FONT,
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
  nature: { fontFamily: DEFAULT_FIGURE_FONT, fontSize: 10 },
  science: { fontFamily: DEFAULT_FIGURE_FONT, fontSize: 10 },
  ieee: { fontFamily: DEFAULT_FIGURE_FONT, fontSize: 10 },
  cncore: { fontFamily: DEFAULT_FIGURE_FONT, fontSize: 12 },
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

export function matplotlibFontFamilies(family: string): string[] {
  // Matplotlib >=3.6 can fall back per glyph. Do not collapse the mixed
  // Chinese/Latin stack to a single Western font.
  const list=(family||DEFAULT_FIGURE_FONT).split(',').map(s=>s.trim().replace(/^["']|["']$/g,'')).filter(Boolean)
  if(list.some(s=>/Times|Songti|SimSun|STSong|serif/i.test(s)&&s!=='sans-serif')){
    for(const name of ['Songti SC','SimSun','STSong','Noto Serif CJK SC','Liberation Serif','DejaVu Serif','Noto Sans CJK SC','WenQuanYi Micro Hei','WenQuanYi Zen Hei','Droid Sans Fallback'])if(!list.includes(name))list.splice(Math.max(0,list.indexOf('serif')===-1?list.length:list.indexOf('serif')),0,name)
  }
  return list
}
export function matplotlibFontSetup(style: FigureStyle): string {
  const families=matplotlibFontFamilies(style.fontFamily)
  return `plt.rcParams.update({
    "font.family": ${JSON.stringify(families)},
    "font.serif": ["Times New Roman", "Songti SC", "SimSun", "STSong", "Noto Serif CJK SC", "Liberation Serif", "DejaVu Serif", "Noto Sans CJK SC", "WenQuanYi Micro Hei", "WenQuanYi Zen Hei", "Droid Sans Fallback"],
    "font.sans-serif": ["Arial", "Helvetica", "PingFang SC", "Microsoft YaHei", "SimHei", "Noto Sans CJK SC", "WenQuanYi Micro Hei", "WenQuanYi Zen Hei", "Droid Sans Fallback"],
    "font.size": ${style.fontSize},
    "axes.titlesize": ${style.titleSize},
    "axes.labelsize": ${style.fontSize + 1},
    "xtick.labelsize": ${style.fontSize},
    "ytick.labelsize": ${style.fontSize},
    "legend.fontsize": ${Math.max(8, style.fontSize - 1)},
})`
}
