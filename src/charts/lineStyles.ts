import type { EChartsOption } from 'echarts'
import type { FigureStyle, LineDash, LinePresetId, MarkerShape, SeriesLineStyle, Sheet } from '../types'
import { figureColors } from '../theme/palettes'

export const LINE_PRESETS: { id: LinePresetId; name: string }[] = [
  { id: 'single', name: '单折线' },
  { id: 'dual', name: '双折线' },
  { id: 'markers', name: '点线图' },
  { id: 'scatter', name: '散点' },
  { id: 'dashed', name: '虚线' },
  { id: 'dotted', name: '点线' },
  { id: 'smooth', name: '平滑曲线' },
  { id: 'step', name: '阶梯线' },
  { id: 'area', name: '面积填充' },
  { id: 'error', name: '误差带' },
]

export const LINE_DASHES: { id: LineDash; name: string }[] = [
  { id: 'solid', name: '实线' },
  { id: 'dashed', name: '虚线' },
  { id: 'dotted', name: '点线' },
  { id: 'dashdot', name: '点划线' },
]

export const MARKER_SHAPES: { id: MarkerShape; name: string }[] = [
  { id: 'circle', name: '圆形' },
  { id: 'rect', name: '方形' },
  { id: 'triangle', name: '三角' },
  { id: 'diamond', name: '菱形' },
  { id: 'cross', name: '十字' },
  { id: 'none', name: '无' },
]

const PRESET_IDS = new Set<LinePresetId>(LINE_PRESETS.map((item) => item.id))
const DASH_IDS = new Set<LineDash>(LINE_DASHES.map((item) => item.id))
const MARKER_IDS = new Set<MarkerShape>(MARKER_SHAPES.map((item) => item.id))

export function lineSeriesKeys(sheet: Sheet): string[] {
  return sheet.columns.filter((_, index) => index > 0 && (index - 1) % 3 === 0)
}

export function normalizeLinePreset(value: unknown): LinePresetId {
  return typeof value === 'string' && PRESET_IDS.has(value as LinePresetId) ? value as LinePresetId : 'error'
}

export function normalizeSeriesLineStyles(raw: unknown): Record<string, SeriesLineStyle> {
  if (!raw || typeof raw !== 'object') return {}
  const out: Record<string, SeriesLineStyle> = {}
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!key || !value || typeof value !== 'object') continue
    const row = value as SeriesLineStyle
    const next: SeriesLineStyle = {}
    if (typeof row.lineWidth === 'number' && Number.isFinite(row.lineWidth)) next.lineWidth = Math.min(6, Math.max(1, row.lineWidth))
    if (typeof row.lineType === 'string' && DASH_IDS.has(row.lineType)) next.lineType = row.lineType
    if (typeof row.marker === 'string' && MARKER_IDS.has(row.marker)) next.marker = row.marker
    if (typeof row.markerSize === 'number' && Number.isFinite(row.markerSize)) next.markerSize = Math.min(16, Math.max(2, row.markerSize))
    if (typeof row.markerFilled === 'boolean') next.markerFilled = row.markerFilled
    if (typeof row.smooth === 'boolean') next.smooth = row.smooth
    if (typeof row.step === 'boolean') next.step = row.step
    if (typeof row.area === 'boolean') next.area = row.area
    if (typeof row.showLine === 'boolean') next.showLine = row.showLine
    if (typeof row.errorBand === 'boolean') next.errorBand = row.errorBand
    if (row.yAxisIndex === 0 || row.yAxisIndex === 1) next.yAxisIndex = row.yAxisIndex
    out[key] = next
  }
  return out
}

export function presetSeriesStyle(preset: LinePresetId, style: FigureStyle): SeriesLineStyle {
  const base: SeriesLineStyle = {
    lineWidth: style.lineWidth,
    lineType: 'solid',
    marker: 'circle',
    markerSize: style.symbolSize,
    markerFilled: true,
    smooth: false,
    step: false,
    area: false,
    showLine: true,
    errorBand: preset === 'error',
    yAxisIndex: 0,
  }
  if (preset === 'markers') return { ...base, marker: 'circle' }
  if (preset === 'scatter') return { ...base, showLine: false, marker: 'circle', errorBand: false }
  if (preset === 'dashed') return { ...base, lineType: 'dashed', marker: 'none', errorBand: false }
  if (preset === 'dotted') return { ...base, lineType: 'dotted', marker: 'none', errorBand: false }
  if (preset === 'smooth') return { ...base, smooth: true, marker: 'none', errorBand: false }
  if (preset === 'step') return { ...base, step: true, marker: 'none', errorBand: false }
  if (preset === 'area') return { ...base, area: true, marker: 'none', errorBand: false }
  if (preset === 'single' || preset === 'dual') return { ...base, errorBand: false }
  return base
}

export function resolveSeriesLineStyle(style: FigureStyle, key: string, index: number): SeriesLineStyle {
  const preset = normalizeLinePreset(style.linePreset)
  const base = presetSeriesStyle(preset, style)
  const own = style.seriesLineStyles?.[key] ?? {}
  const dual = preset === 'dual' && style.lineDualAxis === true && index === 1
  return { ...base, ...own, yAxisIndex: own.yAxisIndex ?? (dual ? 1 : 0) }
}

export function visibleLineSeries(sheet: Sheet, style: FigureStyle): string[] {
  const keys = lineSeriesKeys(sheet)
  const preset = normalizeLinePreset(style.linePreset)
  if (preset === 'single') return keys.slice(0, 1)
  if (preset === 'dual') return keys.slice(0, 2)
  return keys
}

export function lineUsesDualAxis(style: FigureStyle): boolean {
  return normalizeLinePreset(style.linePreset) === 'dual' && style.lineDualAxis === true
}

export function applyLinePreset(style: FigureStyle, preset: LinePresetId): FigureStyle {
  return {
    ...style,
    linePreset: preset,
    lineDualAxis: preset === 'dual' ? style.lineDualAxis === true : false,
    seriesLineStyles: {},
  }
}

export function patchSeriesLineStyle(style: FigureStyle, key: string, patch: SeriesLineStyle): FigureStyle {
  return {
    ...style,
    seriesLineStyles: {
      ...(style.seriesLineStyles ?? {}),
      [key]: { ...(style.seriesLineStyles?.[key] ?? {}), ...patch },
    },
  }
}

export function echartsDash(kind: LineDash | undefined): 'solid' | 'dashed' | 'dotted' | number[] {
  if (kind === 'dashed') return 'dashed'
  if (kind === 'dotted') return 'dotted'
  if (kind === 'dashdot') return [8, 4, 2, 4]
  return 'solid'
}

export function echartsMarker(kind: MarkerShape | undefined): string {
  if (kind === 'rect') return 'rect'
  if (kind === 'triangle') return 'triangle'
  if (kind === 'diamond') return 'diamond'
  if (kind === 'cross') return 'path://M-1,-4 L1,-4 L1,-1 L4,-1 L4,1 L1,1 L1,4 L-1,4 L-1,1 L-4,1 L-4,-1 L-1,-1 Z'
  if (kind === 'none') return 'none'
  return 'circle'
}

export function matplotlibDash(kind: LineDash | undefined): string {
  if (kind === 'dashed') return '--'
  if (kind === 'dotted') return ':'
  if (kind === 'dashdot') return '-.'
  return '-'
}

export function matplotlibMarker(kind: MarkerShape | undefined): string {
  if (kind === 'rect') return 's'
  if (kind === 'triangle') return '^'
  if (kind === 'diamond') return 'D'
  if (kind === 'cross') return 'x'
  if (kind === 'none') return 'None'
  return 'o'
}

export function seriesColor(style: FigureStyle, key: string, index: number): string {
  const colors = figureColors(style)
  return style.seriesColors?.[key] || colors[index % colors.length]
}

type SeriesLike = Record<string, unknown>

export function applyLineStyles(option: EChartsOption, style: FigureStyle, sheet: Sheet): EChartsOption {
  const shown = new Set(visibleLineSeries(sheet, style))
  const keys = lineSeriesKeys(sheet)
  const source = Array.isArray(option.series) ? option.series as SeriesLike[] : []
  const series = source.map((row) => {
    const id = String(row.id ?? '')
    const name = String(row.name ?? '')
    const key = keys.find((item) => item === id || item === name || style.seriesLabels?.[item] === name)
    if (!key || !shown.has(key)) return row
    const index = keys.indexOf(key)
    const line = resolveSeriesLineStyle(style, key, index)
    const color = seriesColor(style, key, index)
    const filled = line.markerFilled !== false
    const opacity = typeof (row.lineStyle as { opacity?: number } | undefined)?.opacity === 'number'
      ? (row.lineStyle as { opacity: number }).opacity
      : 1
    return {
      ...row,
      yAxisIndex: line.yAxisIndex ?? 0,
      smooth: line.smooth === true && line.step !== true,
      step: line.step ? 'middle' : false,
      showSymbol: line.marker !== 'none',
      symbol: echartsMarker(line.marker),
      symbolSize: line.markerSize ?? style.symbolSize,
      lineStyle: {
        ...((row.lineStyle as object) ?? {}),
        width: line.showLine === false ? 0 : (line.lineWidth ?? style.lineWidth),
        type: echartsDash(line.lineType),
        color,
        opacity: line.showLine === false ? 0 : opacity,
      },
      itemStyle: {
        ...((row.itemStyle as object) ?? {}),
        color: filled ? color : '#ffffff',
        borderColor: color,
        borderWidth: filled ? 0 : 1.6,
      },
      areaStyle: line.area ? { color, opacity: 0.16 } : undefined,
    }
  })
  for (let i = 0; i < series.length; i++) {
    const row = series[i]
    if (row.name || !row.areaStyle || typeof row.areaStyle !== 'object') continue
    const owner = series.slice(i + 1).find((item) => item.name)
    const id = String(owner?.id ?? owner?.name ?? '')
    const key = keys.find((item) => item === id || item === owner?.name || style.seriesLabels?.[item] === owner?.name)
    if (!key) continue
    const color = seriesColor(style, key, keys.indexOf(key))
    series[i] = { ...row, areaStyle: { ...(row.areaStyle as object), color }, yAxisIndex: resolveSeriesLineStyle(style, key, keys.indexOf(key)).yAxisIndex ?? 0 }
  }
  return { ...option, series: series as EChartsOption['series'] }
}

export function resolvedLineStyles(sheet: Sheet, style: FigureStyle): Record<string, SeriesLineStyle & { color: string; label: string }> {
  const keys = lineSeriesKeys(sheet)
  const shown = new Set(visibleLineSeries(sheet, style))
  const hidden = new Set(style.hiddenSeries ?? [])
  const out: Record<string, SeriesLineStyle & { color: string; label: string }> = {}
  keys.forEach((key, index) => {
    if (!shown.has(key) || hidden.has(key)) return
    out[key] = {
      ...resolveSeriesLineStyle(style, key, index),
      color: seriesColor(style, key, index),
      label: style.seriesLabels?.[key] || key,
    }
  })
  return out
}

export function addLineSeries(sheet: Sheet): Sheet {
  const index = lineSeriesKeys(sheet).length + 1
  const name = `序列${index}`
  const columns = [...sheet.columns, name, `${name}下限`, `${name}上限`]
  const rows = sheet.rows.map((row, rowIndex) => {
    const seed = Number(row[1]) || 10 + rowIndex
    return [...row, String(seed), String(seed - 1.5), String(seed + 1.5)]
  })
  return { columns, rows }
}

export function removeLineSeries(sheet: Sheet, key?: string): Sheet {
  const keys = lineSeriesKeys(sheet)
  if (keys.length <= 1) return sheet
  const target = key && keys.includes(key) ? key : keys[keys.length - 1]
  const start = sheet.columns.indexOf(target)
  if (start < 1) return sheet
  const drop = new Set([start, start + 1, start + 2])
  return {
    columns: sheet.columns.filter((_, index) => !drop.has(index)),
    rows: sheet.rows.map((row) => row.filter((_, index) => !drop.has(index))),
  }
}
