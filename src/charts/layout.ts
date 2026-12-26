import type { FigureStyle } from '../types'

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
  if (style.title) band += style.titleSize + 8
  if (style.subtitle) band += style.fontSize + 10
  return Math.max(band, 28)
}

export function legendBand(style: FigureStyle, itemCount: number, slot: LegendSlot = legendSlot(style)): number {
  if (slot === 'none' || slot === 'right' || itemCount <= 0) return 0
  const rows = itemCount >= 5 ? 2 : 1
  return rows * (style.fontSize + 12) + 6
}

export function axisNameGap(style: FigureStyle): number {
  const tickExtent = style.fontSize + (style.majorTick === 'out' || style.tickDirection === 'out' ? 14 : 10)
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
  const hasXName = options?.xName !== false && Boolean(style.xlabel)
  const tickBand = style.fontSize + (style.majorTick === 'out' || style.tickDirection === 'out' ? 14 : 10)
  const axisBlock = hasXName ? xGap + style.fontSize + 10 : tickBand + 12
  const bottom = axisBlock + (slot === 'bottom' ? band + 16 : 12) + (options?.extraBottom ?? 0)
  const top = titles + (slot === 'top' ? band + 14 : 10) + (options?.extraTop ?? 0)
  const fontPad = Math.max(0, style.fontSize - 9)
  const left =
    (options?.yName === false ? 48 : 58) + fontPad * 2.4 + (options?.extraLeft ?? 0)
  const right =
    (options?.rightAxis ? 64 : 28) + fontPad * 1.2 + (slot === 'right' ? 124 + fontPad * 4 : 0) + (options?.extraRight ?? 0)
  return {
    grid: { left, right, top, bottom },
    xNameGap: xGap,
    yNameGap: Math.round(42 + fontPad * 1.8),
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
  if (slot === 'top') {
    return { ...base, top: titleBand(style) + 4, left: 'center', orient: 'horizontal' as const }
  }
  if (slot === 'right') {
    return { ...base, right: 10, top: 'middle', orient: 'vertical' as const }
  }
  return { ...base, bottom: 10, left: 'center', orient: 'horizontal' as const }
}
