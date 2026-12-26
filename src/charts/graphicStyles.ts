import type { EChartsOption } from 'echarts'
import type { FigureStyle } from '../types'
import { normalizeStyle } from '../theme/presets'

type SeriesLike = Record<string, unknown>

function asSeries(value: unknown): SeriesLike[] {
  if (!value) return []
  return (Array.isArray(value) ? value : [value]) as SeriesLike[]
}

function opacityOf(style: FigureStyle, current: unknown): number {
  const base = typeof current === 'number' ? current : 1
  if (base <= 0) return 0
  return Math.max(0.05, Math.min(1, base * (style.seriesOpacity / 100)))
}

export function resolvedBarWidthPct(style: FigureStyle, series: SeriesLike[]): number {
  const bars = series.filter((item) => item.type === 'bar')
  const grouped = bars.length > 1 && bars.some((item) => item.barGap != null) && !bars.some((item) => item.stack)
  const pct = grouped ? style.barWidthPct / bars.length : style.barWidthPct
  return Math.max(8, Math.min(85, pct))
}

function decorateSeries(series: SeriesLike, style: FigureStyle, barWidthPct: number): SeriesLike {
  const type = String(series.type ?? '')
  const itemStyle = { ...((series.itemStyle as object) ?? {}) } as Record<string, unknown>
  const next: SeriesLike = { ...series }

  if (type === 'bar') {
    next.barWidth = `${barWidthPct}%`
    itemStyle.borderRadius = style.barBorderRadius
    itemStyle.borderWidth = style.barBorderWidth
    if (style.barBorderWidth > 0 && itemStyle.borderColor == null) itemStyle.borderColor = '#1A1A1A'
    itemStyle.opacity = opacityOf(style, itemStyle.opacity)
    next.itemStyle = itemStyle
    return next
  }

  if (type === 'line') {
    const lineStyle = { ...((series.lineStyle as object) ?? {}) } as Record<string, unknown>
    lineStyle.width = style.lineWidth
    lineStyle.opacity = opacityOf(style, lineStyle.opacity)
    next.lineStyle = lineStyle
    if (series.areaStyle && typeof series.areaStyle === 'object') {
      const areaStyle = { ...(series.areaStyle as object) } as Record<string, unknown>
      areaStyle.opacity = opacityOf(style, areaStyle.opacity)
      next.areaStyle = areaStyle
    }
    if (series.showSymbol !== false && series.symbol !== 'none') next.symbolSize = style.symbolSize
    itemStyle.opacity = opacityOf(style, itemStyle.opacity)
    next.itemStyle = itemStyle
    return next
  }

  if (type === 'scatter' || type === 'effectScatter') {
    if (typeof series.symbolSize === 'function') {
      const base = series.symbolSize as (value: number[]) => number
      const scale = style.symbolSize / 7
      next.symbolSize = (value: number[]) => Math.max(2, base(value) * scale)
    } else if (series.symbolSize !== 1) {
      next.symbolSize = style.symbolSize
    }
    itemStyle.opacity = opacityOf(style, itemStyle.opacity)
    next.itemStyle = itemStyle
    return next
  }

  if (type === 'boxplot' || type === 'heatmap' || type === 'radar') {
    itemStyle.opacity = opacityOf(style, itemStyle.opacity)
    if (type === 'boxplot') itemStyle.borderWidth = Math.max(style.barBorderWidth, Number(itemStyle.borderWidth ?? 1))
    next.itemStyle = itemStyle
  }

  return next
}

export function applyGraphicStyles(option: EChartsOption, rawStyle: FigureStyle): EChartsOption {
  const style = normalizeStyle(rawStyle)
  const rawSeries = asSeries(option.series)
  const barWidthPct = resolvedBarWidthPct(style, rawSeries)
  const series = rawSeries.map((item) => decorateSeries(item, style, barWidthPct))
  if (!series.length) return option
  return {
    ...option,
    series: Array.isArray(option.series) ? series : series[0],
  } as EChartsOption
}

export const GRAPHIC_STYLE_DEFAULTS = {
  barWidthPct: 54,
  barBorderRadius: 0,
  lineWidth: 2.2,
  symbolSize: 7,
  seriesOpacity: 95,
  barBorderWidth: 0,
} as const
