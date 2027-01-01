import type { EChartsOption } from 'echarts'
import type { FigureStyle, Sheet } from '../types'
import { formatDataNumber } from './elementStyles'
import { normalizeStyle } from '../theme/presets'

type SeriesLike = Record<string, unknown>

function asSeries(value: unknown): SeriesLike[] {
  if (!value) return []
  return (Array.isArray(value) ? value : [value]) as SeriesLike[]
}

export function seriesKeyOf(series: SeriesLike): string {
  return String(series.id ?? series.name ?? '')
}

export function originSeriesKey(name: string | undefined): string {
  const raw = String(name ?? '')
  return raw.endsWith('误差') ? raw.slice(0, -2) : raw
}

export function resolveSeriesKey(style: FigureStyle, seriesName: string | undefined): string {
  const raw = originSeriesKey(seriesName)
  if (!raw || raw === '显著性') return raw
  const labels = style.seriesLabels ?? {}
  if (Object.prototype.hasOwnProperty.call(labels, raw)) return raw
  const match = Object.entries(labels).find(([, label]) => label === raw)
  return match?.[0] ?? raw
}

export function displaySeriesName(style: FigureStyle, key: string): string {
  return style.seriesLabels?.[key] || key
}

export function visibleSeriesKeys(option: EChartsOption, style: FigureStyle): string[] {
  const hidden = new Set(style.hiddenSeries ?? [])
  const keys: string[] = []
  for (const series of asSeries(option.series)) {
    const key = originSeriesKey(seriesKeyOf(series))
    if (!key || key === '显著性' || hidden.has(key) || keys.includes(key)) continue
    if (series.type === 'custom') continue
    keys.push(key)
  }
  return keys
}

function paintSeries(series: SeriesLike, color: string | undefined): SeriesLike {
  if (!color) return series
  const itemStyle = { ...((series.itemStyle as object) ?? {}), color }
  const next: SeriesLike = { ...series, itemStyle }
  if (series.lineStyle && typeof series.lineStyle === 'object') {
    next.lineStyle = { ...(series.lineStyle as object), color }
  }
  return next
}

function applyLabelOverride(series: SeriesLike, style: FigureStyle, key: string): SeriesLike {
  const overrides = style.dataLabelOverrides ?? {}
  const label = { ...((series.label as object) ?? {}) } as Record<string, unknown>
  const previous = label.formatter
  label.formatter = (params: { dataIndex?: number; value?: unknown; data?: unknown }) => {
    const override = overrides[`${key}:${params.dataIndex ?? 0}`]
    if (override !== undefined) return override
    if (typeof previous === 'function') return (previous as (value: typeof params) => string)(params)
    if (typeof previous === 'string') return previous
    const value = Array.isArray(params.value) ? params.value[params.value.length - 1] : params.value ?? params.data
    return value == null ? '' : formatDataNumber(value,style)
  }
  if (style.showLabels === false || style.showDataLabels === false) label.show = false
  return { ...series, label }
}

export function applySeriesPresentation(option: EChartsOption, rawStyle: FigureStyle, sheet?: Sheet): EChartsOption {
  const style = normalizeStyle(rawStyle)
  const hidden = new Set(style.hiddenSeries ?? [])
  const source = asSeries(option.series)
  const kept: SeriesLike[] = []
  let pendingSilent: SeriesLike[] = []

  for (const raw of source) {
    const key = seriesKeyOf(raw)
    const origin = originSeriesKey(key)
    if (origin === '显著性' || key === '显著性') {
      if (style.showSignificance === false) continue
      const label = { ...((raw.label as object) ?? {}) } as Record<string, unknown>
      label.show = true
      label.formatter = (params: { dataIndex?: number }) => {
        const index = params.dataIndex ?? 0
        const sigCol = sheet ? Math.max(0, sheet.columns.indexOf('显著性')) : 5
        return style.significanceLabels?.[String(index)] ?? sheet?.rows[index]?.[sigCol >= 0 ? sigCol : 5] ?? ''
      }
      kept.push({ ...raw, id: '显著性', name: '显著性', label })
      continue
    }
    if (!key) {
      pendingSilent.push(raw)
      continue
    }
    if (hidden.has(origin)) {
      pendingSilent = []
      continue
    }
    const display = displaySeriesName(style, origin)
    const renamedName = key.endsWith('误差') ? `${display}误差` : display
    let next: SeriesLike = {
      ...raw,
      id: key,
      name: renamedName,
    }
    next = paintSeries(next, style.seriesColors?.[origin])
    if (raw.type !== 'custom') next = applyLabelOverride(next, style, origin)
    kept.push(...pendingSilent, next)
    pendingSilent = []
  }
  kept.push(...pendingSilent)

  const legend = option.legend
  let nextLegend = legend
  if (legend && !Array.isArray(legend)) {
    const data = (legend as { data?: unknown }).data
    nextLegend = {
      ...(legend as object),
      show: style.showLegend && (legend as { show?: boolean }).show !== false,
      data: Array.isArray(data)
        ? data
            .map((item) => (typeof item === 'string' ? item : String((item as { name?: string }).name ?? '')))
            .filter((name) => !hidden.has(originSeriesKey(name)))
            .map((name) => displaySeriesName(style, originSeriesKey(name)))
        : data,
    } as EChartsOption['legend']
  }

  return {
    ...option,
    legend: nextLegend,
    series: Array.isArray(option.series) ? kept : kept[0],
  } as EChartsOption
}
