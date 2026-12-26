import type { FigureStyle } from '../types'
import { targetFontSize } from './elementStyles'

export type LegendSlot = 'top' | 'bottom' | 'right' | 'none'

export type CartesianLayout = {
  grid: { left: number; right: number; top: number; bottom: number }
  xNameGap: number
  yNameGap: number
  slot: LegendSlot
  titleBand: number
  legendBand: number
}

export function legendSlot(style: FigureStyle): LegendSlot {
  if (!style.showLegend) return 'none'
  if (style.legendPosition === 'top' || style.legendPosition === 'outside') return 'top'
  if (style.legendPosition === 'right') return 'right'
  return 'bottom'
}

export function resolvedLegendPosition(style: FigureStyle): 'top' | 'bottom' | 'right' {
  const slot = legendSlot({ ...style, showLegend: true })
  return slot === 'none' ? 'bottom' : slot
}

export function titleBand(style: FigureStyle): number {
  let band = 8
  const titleSize = targetFontSize(style, 'title', style.titleSize)
  if (style.title || style.elementStyles?.title?.text) band += titleSize + 8
  if (style.subtitle) band += style.fontSize + 10
  return Math.max(band, 28)
}

export function legendBand(style: FigureStyle, itemCount: number, slot: LegendSlot = legendSlot(style)): number {
  if (slot === 'none' || slot === 'right' || itemCount <= 0) return 0
  const rows = itemCount >= 5 ? 2 : 1
  return rows * (targetFontSize(style, 'legend', style.fontSize) + 12) + 6
}

export function axisNameGap(style: FigureStyle): number {
  const tickSize = targetFontSize(style, 'xAxisTicks', style.fontSize)
  const rotate = style.elementStyles?.xAxisTicks?.rotate ?? 0
  const tickExtent = tickSize + (style.majorTick === 'out' || style.tickDirection === 'out' ? 14 : 10) + (rotate >= 45 ? tickSize : rotate > 0 ? 8 : 0)
  return Math.round(tickExtent + 12)
}

export function cartesianLayout(
  style: FigureStyle,
  options?: {
    legendItems?: number
    rightAxis?: boolean
    xName?: boolean
    yName?: boolean
    extraTop?: number
    extraBottom?: number
    extraRight?: number
    extraLeft?: number
  },
): CartesianLayout {
  const slot = legendSlot(style)
  const band = legendBand(style, options?.legendItems ?? 3, slot)
  const titles = titleBand(style)
  const xGap = axisNameGap(style)
  const hasXName = options?.xName !== false && Boolean(style.xlabel || style.elementStyles?.xAxisName?.text)
  const tickSize = targetFontSize(style, 'xAxisTicks', style.fontSize)
  const tickBand = tickSize + (style.majorTick === 'out' || style.tickDirection === 'out' ? 14 : 10)
  const axisBlock = hasXName ? xGap + targetFontSize(style, 'xAxisName', style.fontSize) + 10 : tickBand + 12
  const bottom = axisBlock + (slot === 'bottom' ? band + 16 : 12) + (options?.extraBottom ?? 0)
  const top = titles + (slot === 'top' ? band + 14 : 10) + (options?.extraTop ?? 0)
  const fontPad = Math.max(0, Math.max(style.fontSize, targetFontSize(style, 'yAxisTicks', style.fontSize), targetFontSize(style, 'yAxisName', style.fontSize)) - 9)
  const yFormat = style.elementStyles?.yAxisTicks?.numberFormat
  const formatPad = yFormat === 'scientific' || yFormat === 'thousands' || yFormat === 'percent' ? 22 : 0
  const left =
    (options?.yName === false ? 48 : 58) + fontPad * 2.4 + formatPad + (options?.extraLeft ?? 0)
  const right =
    (options?.rightAxis ? 64 : 28) + fontPad * 1.2 + (slot === 'right' ? 124 + fontPad * 4 : 0) + (options?.extraRight ?? 0)
  return {
    grid: { left, right, top, bottom },
    xNameGap: xGap,
    yNameGap: Math.round(42 + fontPad * 1.8 + formatPad),
    slot,
    titleBand: titles,
    legendBand: band,
  }
}

export function legendOption(style: FigureStyle, extra?: Record<string, unknown>) {
  const slot = legendSlot(style)
  if (slot === 'none') return { show: false, ...extra }
  const base = {
    show: true,
    itemWidth: 12,
    itemHeight: 8,
    itemGap: 14,
    textStyle: { fontSize: style.fontSize, fontFamily: style.fontFamily, color: '#1A1A1A' },
    ...extra,
  }
  if (style.legendDrag) {
    return {
      ...base,
      left: `${style.legendDrag.leftPct}%`,
      top: `${style.legendDrag.topPct}%`,
      right: undefined,
      bottom: undefined,
      orient: slot === 'right' ? ('vertical' as const) : ('horizontal' as const),
    }
  }
  if (slot === 'top') {
    return { ...base, top: titleBand(style) + 4, left: 'center', orient: 'horizontal' as const }
  }
  if (slot === 'right') {
    return { ...base, right: 10, top: 'middle', orient: 'vertical' as const }
  }
  return { ...base, bottom: 10, left: 'center', orient: 'horizontal' as const }
}
