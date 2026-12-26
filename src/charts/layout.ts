import type { FigureStyle } from '../types'
import { targetFontSize } from './elementStyles'

export type LegendSlot = 'top' | 'bottom' | 'right' | 'inside' | 'none'

export function resolvedLegendOrient(style: FigureStyle): 'horizontal' | 'vertical' {
  if (style.legendOrient === 'horizontal' || style.legendOrient === 'vertical') return style.legendOrient
  return style.legendPosition === 'right' ? 'vertical' : 'horizontal'
}

export function legendItemMetrics(style: FigureStyle): { itemWidth: number; itemHeight: number; itemGap: number } {
  const itemWidth = style.legendItemSize ?? 12
  return {
    itemWidth,
    itemHeight: Math.max(6, Math.round(itemWidth * 0.67)),
    itemGap: style.legendItemGap ?? 14,
  }
}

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
  if (style.legendPosition === 'topRight' || style.legendPosition === 'topLeft' || style.legendPosition === 'inside') return 'inside'
  return 'bottom'
}

export function resolvedLegendPosition(style: FigureStyle): FigureStyle['legendPosition'] {
  if (style.legendPosition === 'outside') return 'top'
  if (style.legendPosition === 'inside') return 'topRight'
  return style.legendPosition || 'bottom'
}

export function titleBand(style: FigureStyle): number {
  let band = 8
  const titleSize = targetFontSize(style, 'title', style.titleSize)
  if (style.title || style.elementStyles?.title?.text) band += titleSize + 8
  if (style.subtitle) band += style.fontSize + 10
  return Math.max(band, 28)
}

export function legendBand(style: FigureStyle, itemCount: number, slot: LegendSlot = legendSlot(style)): number {
  if (slot === 'none' || slot === 'right' || slot === 'inside' || itemCount <= 0) return 0
  const font = targetFontSize(style, 'legend', style.fontSize)
  const metrics = legendItemMetrics(style)
  const row = Math.max(font, metrics.itemHeight) + 8
  const box = style.legendBox ? 12 : 0
  if (resolvedLegendOrient(style) === 'vertical') {
    return itemCount * row + Math.max(0, itemCount - 1) * Math.max(4, metrics.itemGap - 6) + box + 16
  }
  const rows = itemCount >= 5 ? 2 : 1
  return rows * row + box + 6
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
  const rightLegend = slot === 'right'
    ? (resolvedLegendOrient(style) === 'horizontal' ? 196 : 136) + fontPad * 4
    : 0
  const right =
    (options?.rightAxis ? 64 : 28) + fontPad * 1.2 + rightLegend + (options?.extraRight ?? 0)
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
  if (!style.showLegend) return { show: false, ...extra }
  const slot = legendSlot(style)
  const metrics = legendItemMetrics(style)
  const orient = resolvedLegendOrient(style)
  const layout = cartesianLayout(style, {
    legendItems: Array.isArray(extra?.data) ? extra.data.length : 3,
  })
  const base = {
    ...extra,
    show: true,
    selectedMode: false,
    triggerEvent: true,
    itemWidth: metrics.itemWidth,
    itemHeight: metrics.itemHeight,
    itemGap: metrics.itemGap,
    orient,
    textStyle: { fontSize: style.fontSize, fontFamily: style.fontFamily, color: '#1A1A1A' },
    backgroundColor: style.legendBox ? '#ffffff' : 'transparent',
    borderColor: style.legendBox ? '#333333' : 'transparent',
    borderWidth: style.legendBox ? 1 : 0,
    padding: style.legendBox ? [6, 10] : 5,
  }
  if (style.legendDrag) {
    return {
      ...base,
      left: `${style.legendDrag.leftPct}%`,
      top: `${style.legendDrag.topPct}%`,
      right: undefined,
      bottom: undefined,
      orient,
    }
  }
  if (slot === 'top') {
    return { ...base, top: titleBand(style) + 4, left: 'center', right: undefined, bottom: undefined }
  }
  if (slot === 'right') {
    return { ...base, right: 10, top: 'middle', left: undefined, bottom: undefined }
  }
  if (style.legendPosition === 'topLeft' || style.legendPosition === 'inside') {
    return { ...base, left: layout.grid.left + 8, top: layout.grid.top + 8, right: undefined, bottom: undefined }
  }
  if (style.legendPosition === 'topRight') {
    return { ...base, right: layout.grid.right + 8, top: layout.grid.top + 8, left: undefined, bottom: undefined }
  }
  return { ...base, bottom: 14, left: 'center', right: undefined, top: undefined }
}
