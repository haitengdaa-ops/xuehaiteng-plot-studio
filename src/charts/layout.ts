import type { FigureStyle } from '../types'
import { resolveAxisTicks } from '../theme/presets'
import { targetFontSize } from './elementStyles'
import { titleOrient } from './titleLayout'

export type LegendSlot = 'top' | 'bottom' | 'right' | 'inside' | 'none'

export type LayoutViewport = { width: number; height: number }

let layoutViewport: LayoutViewport = { width: 1120, height: 640 }

export function setLayoutViewport(width: number, height: number, exact = false): void {
  layoutViewport = {
    width: Math.max(exact ? 1 : 320, Math.round(width) || 1120),
    height: Math.max(exact ? 1 : 240, Math.round(height) || 640),
  }
}

export function getLayoutViewport(): LayoutViewport {
  return layoutViewport
}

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

export type LayoutOptions = {
  legendItems?: number
  rightAxis?: boolean
  xName?: boolean
  yName?: boolean
  extraTop?: number
  extraBottom?: number
  extraRight?: number
  extraLeft?: number
}

function titleText(style: FigureStyle): string {
  return String(style.elementStyles?.title?.text ?? style.title ?? '')
}

export function titleOccupiesTopMargin(style: FigureStyle): boolean {
  if (style.showTitle === false) return false
  if (!titleText(style) && !style.subtitle) return false
  if (!style.titlePosition) return titleOrient(style) !== 'vertical'
  return style.titlePosition.topPct < 15
}

export function titleBand(style: FigureStyle): number {
  if (!titleOccupiesTopMargin(style)) return 22
  const titleSize = targetFontSize(style, 'title', style.titleSize)
  if (titleOrient(style) === 'vertical') return 22
  let band = 6 + titleSize + 18
  if (style.subtitle) band += style.fontSize + 8
  return Math.min(Math.max(band, 48), style.subtitle ? 74 : 56)
}

function presetLegendSlot(style: FigureStyle): LegendSlot {
  if (!style.showLegend) return 'none'
  if (style.legendPosition === 'top' || style.legendPosition === 'outside') return 'top'
  if (style.legendPosition === 'right') return 'right'
  if (style.legendPosition === 'topRight' || style.legendPosition === 'topLeft' || style.legendPosition === 'inside') return 'inside'
  return 'bottom'
}

function legendBoxSize(style: FigureStyle, itemCount: number): { width: number; height: number } {
  const font = targetFontSize(style, 'legend', style.fontSize)
  const metrics = legendItemMetrics(style)
  const box = style.legendBox ? 16 : 8
  const count = Math.max(1, itemCount)
  if (resolvedLegendOrient(style) === 'vertical') {
    return {
      width: Math.max(78, metrics.itemWidth + font * 4.6 + box),
      height: count * Math.max(font, metrics.itemHeight) + Math.max(0, count - 1) * metrics.itemGap + box,
    }
  }
  return {
    width: count * (metrics.itemWidth + font * 3.4 + metrics.itemGap) + box,
    height: Math.max(font, metrics.itemHeight) + box,
  }
}

export function legendBand(style: FigureStyle, itemCount: number, slot: LegendSlot = legendSlot(style)): number {
  if (slot === 'none' || slot === 'right' || slot === 'inside' || itemCount <= 0) return 0
  const font = targetFontSize(style, 'legend', style.fontSize)
  const metrics = legendItemMetrics(style)
  const row = Math.max(font, metrics.itemHeight) + 8
  const box = style.legendBox ? 12 : 0
  if (resolvedLegendOrient(style) === 'vertical') {
    return itemCount * row + Math.max(0, itemCount - 1) * Math.max(4, metrics.itemGap - 6) + box + 12
  }
  const rows = itemCount >= 5 ? 2 : 1
  return rows * row + box + 8
}

function layoutForSlot(style: FigureStyle, slot: LegendSlot, options?: LayoutOptions): CartesianLayout {
  const band = legendBand(style, options?.legendItems ?? 3, slot)
  const titles = titleBand(style)
  const xGap = axisNameGap(style)
  const showXTicks = style.showXTicks !== false
  const showYTicks = style.showYTicks !== false
  const hasXName = options?.xName !== false && style.showXAxisName !== false && Boolean(style.xlabel || style.elementStyles?.xAxisName?.text)
  const hasYName = options?.yName !== false && style.showYAxisName !== false && Boolean(style.ylabel || style.elementStyles?.yAxisName?.text)
  const tickSize = targetFontSize(style, 'xAxisTicks', style.fontSize)
  const yDecimals = style.elementStyles?.yAxisTicks?.decimals ?? style.numberDecimals ?? 2
  const xDecimals = style.elementStyles?.xAxisTicks?.decimals ?? style.numberDecimals ?? 2
  const decimalPad = yDecimals === 'auto' ? 0 : Math.max(0, Number(yDecimals)) * 12
  const xDecimalPad = !showXTicks || xDecimals === 'auto' ? 0 : Math.max(0, Number(xDecimals)) * 6
  const tickBand = showXTicks
    ? tickSize + (resolveAxisTicks(style,'bottom').major === 'out' || resolveAxisTicks(style,'bottom').minor === 'out' ? 12 : 8) + xDecimalPad
    : 6
  const axisBlock = hasXName
    ? tickBand + targetFontSize(style, 'xAxisName', style.fontSize) + 16
    : tickBand + 10
  const legendBottom = slot === 'bottom' ? Math.max(30, band + 6) : 0
  const legendTop = slot === 'top' ? Math.max(28, band + 4) : 0
  const bottom = axisBlock + legendBottom + (options?.extraBottom ?? 0)
  const outPad = (side: 'top'|'left'|'right') => style.spines[side] && (resolveAxisTicks(style,side).major==='out'||resolveAxisTicks(style,side).minor==='out') ? 6 : 0
  const top = titles + legendTop + (options?.extraTop ?? 0) + outPad('top')
  const fontPad = Math.max(0, Math.max(style.fontSize, targetFontSize(style, 'yAxisTicks', style.fontSize), targetFontSize(style, 'yAxisName', style.fontSize)) - 9)
  const yFormat = style.elementStyles?.yAxisTicks?.numberFormat
  const formatPad = yFormat === 'scientific' || yFormat === 'thousands' || yFormat === 'percent' ? 22 : 0
  const verticalTitlePad=style.showTitle!==false && titleOrient(style)==='vertical' && !style.titlePosition ? targetFontSize(style,'title',style.titleSize)+10 : 0
  let left = 14 + (options?.extraLeft ?? 0) + outPad('left') + verticalTitlePad
  if (showYTicks) left += 30 + fontPad * 2 + formatPad + decimalPad
  if (hasYName) left += 20 + fontPad
  if (showYTicks) left = Math.max(left, 44 + formatPad + decimalPad)
  const rightBase = options?.rightAxis ? 62 + decimalPad : 28
  const rightLegend = slot === 'right'
    ? legendBoxSize(style, options?.legendItems ?? 3).width + 18 + fontPad * 2
    : 0
  const right = (slot === 'right' ? Math.max(rightBase, rightLegend) : rightBase) + fontPad * 1.1 + (options?.extraRight ?? 0) + outPad('right')
  return {
    grid: {
      left: Math.round(left),
      right: Math.round(right),
      top: Math.round(Math.max(top, showYTicks ? 22 : 16)),
      bottom: Math.round(bottom),
    },
    xNameGap: hasXName ? xGap : Math.round(tickBand + 8),
    yNameGap: Math.round((hasYName ? 36 : 18) + fontPad * 1.6 + formatPad),
    slot,
    titleBand: titles,
    legendBand: band,
  }
}

function draggedLegendSlot(style: FigureStyle, options?: LayoutOptions): LegendSlot {
  const drag = style.legendDrag
  if (!drag) return presetLegendSlot(style)
  const inside = layoutForSlot(style, 'inside', options)
  const { width, height } = layoutViewport
  const box = legendBoxSize(style, options?.legendItems ?? 3)
  const x = (drag.leftPct / 100) * width
  const y = (drag.topPct / 100) * height
  const plotTop = inside.grid.top
  const plotBottom = height - inside.grid.bottom
  const plotRight = width - inside.grid.right
  const centerX = x + box.width / 2
  const centerY = y + box.height / 2
  if (y + box.height <= plotTop + 2 || centerY < plotTop) return 'top'
  if (y >= plotBottom - 2 || centerY > plotBottom) return 'bottom'
  if (x >= plotRight - 2 || centerX > plotRight) return 'right'
  return 'inside'
}

export function legendSlot(style: FigureStyle, options?: LayoutOptions): LegendSlot {
  if (!style.showLegend) return 'none'
  if (style.legendDrag) return draggedLegendSlot(style, options)
  return presetLegendSlot(style)
}

export function resolvedLegendPosition(style: FigureStyle): FigureStyle['legendPosition'] {
  if (style.legendPosition === 'outside') return 'top'
  if (style.legendPosition === 'inside') return 'topRight'
  return style.legendPosition || 'bottom'
}

export function axisNameGap(style: FigureStyle): number {
  const tickSize = targetFontSize(style, 'xAxisTicks', style.fontSize)
  const rotate = style.elementStyles?.xAxisTicks?.rotate ?? 0
  const tickExtent = tickSize + (style.majorTick === 'out' || style.tickDirection === 'out' ? 14 : 10) + (rotate >= 45 ? tickSize : rotate > 0 ? 8 : 0)
  return Math.round(tickExtent + 12)
}

export function cartesianLayout(style: FigureStyle, options?: LayoutOptions): CartesianLayout {
  return layoutForSlot(style, legendSlot(style, options), options)
}

export function legendOption(style: FigureStyle, extra?: Record<string, unknown>) {
  if (!style.showLegend) return { show: false, ...extra }
  const slot = legendSlot(style, { legendItems: Array.isArray(extra?.data) ? extra.data.length : 3 })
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
  return { ...base, bottom: 12, left: 'center', right: undefined, top: undefined }
}

export function niceAxisMax(peak: number): number {
  if (!Number.isFinite(peak) || peak <= 0) return 1
  const step = peak <= 1 ? 0.1 : peak <= 4 ? 0.5 : peak <= 12 ? 1 : peak <= 30 ? 5 : peak <= 80 ? 10 : 20
  return Number((Math.ceil(peak / step) * step).toPrecision(6))
}

// Layout the square matrix and its colour scale as one centered group.
export function correlationTriangleRects(
  width: number, height: number, style: FigureStyle, labels: string[], plotAspect = 1,
): [[number, number, number, number], [number, number, number, number]] {
  const font = Math.max(8, style.fontSize)
  const labelWidth = Math.max(font * 2, ...labels.map(label =>
    Array.from(label).reduce((sum, char) => sum + (/[^\x00-\x7F]/.test(char) ? font : font * .62), 0)))
  const left = Math.min(width * .29, labelWidth + (style.showYAxisName !== false && style.ylabel ? 44 : 12) + 8)
  const right = Math.min(width * .055, 16)
  const gap = Math.min(width * .23, Math.max(42, font * 4.5 + 10))
  const bar = Math.max(8, Math.min(18, width * .026))
  const top = Math.min(height * .27, style.showTitle !== false ? style.titleSize + (style.subtitle ? font + 22 : 20) : 12)
  const bottom = Math.min(height * .29, (style.showXAxisName !== false && style.xlabel ? 34 : 8) + font + 14)
  const aspect=Number.isFinite(plotAspect)&&plotAspect>0?plotAspect:1
  const plotW = Math.max(1, Math.min(width - left - gap - bar - right, (height - top - bottom)*aspect))
  const plotH=plotW/aspect
  const x = left + Math.max(0, width - left - gap - bar - right - plotW) / 2
  const y = top + Math.max(0, height - top - bottom - plotH) / 2
  // Matplotlib and ECharts share normalized [left,bottom,width,height].
  const rect = (x: number, y: number, w: number, h: number): [number, number, number, number] =>
    [x / width, 1 - (y + h) / height, w / width, h / height]
  const barHeight = plotH * .9
  return [rect(x,y,plotW,plotH),rect(x+plotW+gap,y+(plotH-barHeight)/2,bar,barHeight)]
}
