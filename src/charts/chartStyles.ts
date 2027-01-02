import type { EChartsOption } from 'echarts'
import type {
  AreaMode,
  BarLayout,
  ChartFamily,
  ChartOptions,
  FigureStyle,
  HatchPattern,
  HistMode,
  LineDash,
  SeriesChartStyle,
  Sheet,
  TemplateId,
} from '../types'
import { figureColors } from '../theme/palettes'
import { echartsDash, echartsMarker, lineHidden, matplotlibDash, matplotlibMarker } from './lineStyles'
import { resolveSeriesKey } from './seriesPresentation'
import { decorateLineStrokes, legendStrokeIcon } from './strokePass'
import { styleElementKeys } from './styleElements'

export const CHART_FAMILIES: Record<TemplateId, ChartFamily> = {
  'multi-line-ci': 'line',
  'dual-axis': 'line',
  'stage-mean-decay': 'line',
  'control-chart': 'line',
  'rolling-mean': 'line',
  'step-response': 'line',
  ecdf: 'line',
  'inset-zoom': 'line',
  'model-residual': 'line',
  'slope-graph': 'line',
  'spectral-waterfall-3d': 'line',
  'bubble-regression': 'scatter',
  'observed-model': 'scatter',
  'parity-plot': 'scatter',
  'qq-normal': 'scatter',
  'bland-altman': 'scatter',
  'taylor-diagram': 'scatter',
  'pca-biplot': 'scatter',
  'ternary-scatter': 'scatter',
  'joint-marginal': 'scatter',
  'scatter-matrix': 'scatter',
  'forest-interval': 'scatter',
  'grouped-bar-error': 'bar',
  'critic-weights': 'bar',
  'stacked-bar-total': 'bar',
  'normalized-stack': 'bar',
  pareto: 'bar',
  'broken-axis-bars': 'bar',
  'waterfall-change': 'bar',
  lollipop: 'bar',
  dumbbell: 'bar',
  'sobol-intervals': 'bar',
  'bar-line-dual': 'bar',
  'mc-winrate': 'bar',
  'stacked-area': 'area',
  'box-scatter': 'box',
  raincloud: 'box',
  'kde-hist': 'histogram',
  'ridge-density': 'histogram',
  radar: 'radar',
  'corr-heatmap': 'heatmap',
  'e-critic-heatmap': 'heatmap',
  'cluster-heatmap': 'heatmap',
  'correlation-triangle': 'heatmap',
  'vector-scalar-field': 'heatmap',
  'contour-observations': 'contour',
  'surface-contour': 'contour',
  'surface-3d': 'contour',
  'surface-observations': 'contour',
  sankey: 'flow',
}

export const FAMILY_PRESETS: Record<ChartFamily, { id: string; name: string }[]> = {
  line: [
    { id: 'markers', name: '点线' },
    { id: 'dashed', name: '虚线' },
    { id: 'dotted', name: '点线型' },
    { id: 'smooth', name: '平滑' },
    { id: 'step', name: '阶梯' },
    { id: 'scatter', name: '散点' },
    { id: 'area', name: '面积' },
  ],
  scatter: [
    { id: 'filled', name: '实心点' },
    { id: 'hollow', name: '空心点' },
    { id: 'connect', name: '点线连接' },
    { id: 'fit', name: '拟合线' },
  ],
  bar: [
    { id: 'grouped', name: '分组柱' },
    { id: 'stacked', name: '堆叠柱' },
    { id: 'percent', name: '百分比' },
    { id: 'horizontal', name: '横向柱' },
    { id: 'hatch', name: '斜线填充' },
  ],
  area: [
    { id: 'stacked', name: '堆叠面积' },
    { id: 'percent', name: '百分比' },
    { id: 'overlay', name: '叠加面积' },
    { id: 'fill', name: '仅填充' },
  ],
  box: [
    { id: 'points', name: '箱线+散点' },
    { id: 'box', name: '仅箱线' },
    { id: 'notch', name: '缺口箱' },
    { id: 'mean', name: '均值标记' },
  ],
  histogram: [
    { id: 'filled', name: '填充直方' },
    { id: 'step', name: '阶梯直方' },
    { id: 'density', name: '密度曲线' },
    { id: 'curve', name: '仅密度' },
  ],
  radar: [
    { id: 'fill', name: '填充雷达' },
    { id: 'line', name: '线框雷达' },
    { id: 'markers', name: '带标记' },
  ],
  heatmap: [
    { id: 'cells', name: '色块' },
    { id: 'labels', name: '带标签' },
    { id: 'border', name: '网格描边' },
  ],
  contour: [
    { id: 'surface', name: '色阶曲面' },
    { id: 'lines', name: '等高线' },
    { id: 'labels', name: '带标注' },
  ],
  flow: [
    { id: 'gradient', name: '渐变流' },
    { id: 'solid', name: '实色流' },
    { id: 'labels', name: '显示标签' },
  ],
}

export const HATCHES: { id: HatchPattern; name: string }[] = [
  { id: 'none', name: '无' },
  { id: 'slash', name: '斜线' },
  { id: 'backslash', name: '反斜线' },
  { id: 'cross', name: '交叉' },
  { id: 'dot', name: '点纹' },
]

const FAMILY_IDS = new Set(Object.keys(FAMILY_PRESETS) as ChartFamily[])
const HATCH_IDS = new Set(HATCHES.map((item) => item.id))
const BAR_LAYOUTS = new Set<BarLayout>(['grouped', 'stacked', 'percent', 'horizontal'])
const AREA_MODES = new Set<AreaMode>(['stacked', 'percent', 'overlay'])
const HIST_MODES = new Set<HistMode>(['filled', 'step'])

export function chartFamily(templateId: TemplateId): ChartFamily {
  return CHART_FAMILIES[templateId] ?? 'line'
}

export function familyTitle(family: ChartFamily): string {
  if (family === 'line') return '折线样式'
  if (family === 'scatter') return '散点样式'
  if (family === 'bar') return '柱状样式'
  if (family === 'area') return '面积样式'
  if (family === 'box') return '箱线样式'
  if (family === 'histogram') return '直方图样式'
  if (family === 'radar') return '雷达样式'
  if (family === 'heatmap') return '热力样式'
  if (family === 'contour') return '曲面样式'
  return '流向样式'
}

export function normalizeChartPreset(family: ChartFamily, value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  return FAMILY_PRESETS[family].some((item) => item.id === value) ? value : undefined
}

export function normalizeChartOptions(raw: unknown): ChartOptions {
  if (!raw || typeof raw !== 'object') return {}
  const row = raw as ChartOptions
  const next: ChartOptions = {}
  if (typeof row.barLayout === 'string' && BAR_LAYOUTS.has(row.barLayout)) next.barLayout = row.barLayout
  if (typeof row.showErrorBars === 'boolean') next.showErrorBars = row.showErrorBars
  if (typeof row.showValueLabels === 'boolean') next.showValueLabels = row.showValueLabels
  if (typeof row.hatch === 'string' && HATCH_IDS.has(row.hatch)) next.hatch = row.hatch
  if (typeof row.areaMode === 'string' && AREA_MODES.has(row.areaMode)) next.areaMode = row.areaMode
  if (typeof row.areaOpacity === 'number' && Number.isFinite(row.areaOpacity)) next.areaOpacity = Math.min(1, Math.max(0.05, row.areaOpacity))
  if (typeof row.areaLine === 'boolean') next.areaLine = row.areaLine
  if (typeof row.showPoints === 'boolean') next.showPoints = row.showPoints
  if (typeof row.notch === 'boolean') next.notch = row.notch
  if (typeof row.showMean === 'boolean') next.showMean = row.showMean
  if (typeof row.histBins === 'number' && Number.isFinite(row.histBins)) next.histBins = Math.min(40, Math.max(4, Math.round(row.histBins)))
  if (typeof row.histMode === 'string' && HIST_MODES.has(row.histMode)) next.histMode = row.histMode
  if (typeof row.histDensity === 'boolean') next.histDensity = row.histDensity
  if (typeof row.radarFill === 'boolean') next.radarFill = row.radarFill
  if (typeof row.radarMarkers === 'boolean') next.radarMarkers = row.radarMarkers
  if (typeof row.contourLines === 'boolean') next.contourLines = row.contourLines
  if (typeof row.contourLabels === 'boolean') next.contourLabels = row.contourLabels
  if (typeof row.heatLabels === 'boolean') next.heatLabels = row.heatLabels
  if (typeof row.heatBorder === 'boolean') next.heatBorder = row.heatBorder
  if (typeof row.scatterConnect === 'boolean') next.scatterConnect = row.scatterConnect
  if (typeof row.scatterFit === 'boolean') next.scatterFit = row.scatterFit
  if (typeof row.sankeyGradient === 'boolean') next.sankeyGradient = row.sankeyGradient
  return next
}

export function normalizeSeriesChartStyles(raw: unknown): Record<string, SeriesChartStyle> {
  if (!raw || typeof raw !== 'object') return {}
  const out: Record<string, SeriesChartStyle> = {}
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!key || !value || typeof value !== 'object') continue
    const row = value as SeriesChartStyle
    const next: SeriesChartStyle = {}
    if (typeof row.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(row.color)) next.color = row.color
    if (typeof row.marker === 'string') next.marker = row.marker as SeriesChartStyle['marker']
    if (typeof row.markerSize === 'number' && Number.isFinite(row.markerSize)) next.markerSize = Math.min(16, Math.max(2, row.markerSize))
    if (typeof row.markerFilled === 'boolean') next.markerFilled = row.markerFilled
    if (typeof row.edge === 'boolean') next.edge = row.edge
    if (typeof row.lineWidth === 'number' && Number.isFinite(row.lineWidth)) next.lineWidth = Math.min(6, Math.max(0, row.lineWidth))
    if (row.lineType === 'solid' || row.lineType === 'dashed' || row.lineType === 'dotted' || row.lineType === 'dashdot' || row.lineType === 'double' || row.lineType === 'none') next.lineType = row.lineType
    if (typeof row.showLine === 'boolean') next.showLine = row.showLine
    if (typeof row.opacity === 'number' && Number.isFinite(row.opacity)) next.opacity = Math.min(1, Math.max(0.05, row.opacity))
    if (typeof row.hatch === 'string' && HATCH_IDS.has(row.hatch)) next.hatch = row.hatch
    if (row.arrowHead === 'none' || row.arrowHead === 'open' || row.arrowHead === 'filled' || row.arrowHead === 'triangle' || row.arrowHead === 'double') next.arrowHead = row.arrowHead
    if (typeof row.arrowSize === 'number' && Number.isFinite(row.arrowSize)) next.arrowSize = Math.min(24, Math.max(4, row.arrowSize))
    out[key] = next
  }
  return out
}

export function resolvedChartOptions(style: FigureStyle): Required<ChartOptions> {
  const own = normalizeChartOptions(style.chartOptions)
  return {
    barLayout: own.barLayout ?? 'grouped',
    showErrorBars: own.showErrorBars ?? true,
    showValueLabels: own.showValueLabels ?? false,
    hatch: own.hatch ?? 'none',
    areaMode: own.areaMode ?? 'stacked',
    areaOpacity: own.areaOpacity ?? 0.55,
    areaLine: own.areaLine ?? true,
    showPoints: own.showPoints ?? true,
    notch: own.notch ?? false,
    showMean: own.showMean ?? true,
    histBins: own.histBins ?? 10,
    histMode: own.histMode ?? 'filled',
    histDensity: own.histDensity ?? true,
    radarFill: own.radarFill ?? true,
    radarMarkers: own.radarMarkers ?? true,
    contourLines: own.contourLines ?? true,
    contourLabels: own.contourLabels ?? true,
    heatLabels: own.heatLabels ?? style.showLabels === true,
    heatBorder: own.heatBorder ?? false,
    scatterConnect: own.scatterConnect ?? false,
    scatterFit: own.scatterFit ?? false,
    sankeyGradient: own.sankeyGradient ?? true,
  }
}

export function presetChartOptions(family: ChartFamily, preset: string, style: FigureStyle): ChartOptions {
  const base = resolvedChartOptions({ ...style, chartOptions: {} })
  if (family === 'bar') {
    if (preset === 'stacked') return { ...base, barLayout: 'stacked', showErrorBars: false }
    if (preset === 'percent') return { ...base, barLayout: 'percent', showErrorBars: false }
    if (preset === 'horizontal') return { ...base, barLayout: 'horizontal' }
    if (preset === 'hatch') return { ...base, hatch: 'slash', showValueLabels: false }
    return { ...base, barLayout: 'grouped', hatch: 'none' }
  }
  if (family === 'area') {
    if (preset === 'percent') return { ...base, areaMode: 'percent', areaLine: true }
    if (preset === 'overlay') return { ...base, areaMode: 'overlay', areaLine: true }
    if (preset === 'fill') return { ...base, areaMode: 'stacked', areaLine: false }
    return { ...base, areaMode: 'stacked', areaLine: true }
  }
  if (family === 'box') {
    if (preset === 'box') return { ...base, showPoints: false, showMean: false, notch: false }
    if (preset === 'notch') return { ...base, showPoints: true, showMean: true, notch: true }
    if (preset === 'mean') return { ...base, showPoints: true, showMean: true, notch: false }
    return { ...base, showPoints: true, showMean: true, notch: false }
  }
  if (family === 'histogram') {
    if (preset === 'step') return { ...base, histMode: 'step', histDensity: true }
    if (preset === 'density') return { ...base, histMode: 'filled', histDensity: true }
    if (preset === 'curve') return { ...base, histMode: 'filled', histDensity: true, showPoints: false }
    return { ...base, histMode: 'filled', histDensity: false }
  }
  if (family === 'radar') {
    if (preset === 'line') return { ...base, radarFill: false, radarMarkers: false }
    if (preset === 'markers') return { ...base, radarFill: true, radarMarkers: true }
    return { ...base, radarFill: true, radarMarkers: false }
  }
  if (family === 'heatmap') {
    if (preset === 'labels') return { ...base, heatLabels: true, heatBorder: false }
    if (preset === 'border') return { ...base, heatLabels: true, heatBorder: true }
    return { ...base, heatLabels: false, heatBorder: false }
  }
  if (family === 'contour') {
    if (preset === 'lines') return { ...base, contourLines: true, contourLabels: false }
    if (preset === 'labels') return { ...base, contourLines: true, contourLabels: true }
    return { ...base, contourLines: false, contourLabels: false }
  }
  if (family === 'scatter') {
    if (preset === 'hollow') return { ...base, scatterConnect: false, scatterFit: false }
    if (preset === 'connect') return { ...base, scatterConnect: true, scatterFit: false }
    if (preset === 'fit') return { ...base, scatterConnect: false, scatterFit: true }
    return { ...base, scatterConnect: false, scatterFit: false }
  }
  if (family === 'flow') {
    if (preset === 'solid') return { ...base, sankeyGradient: false }
    return { ...base, sankeyGradient: true }
  }
  if (family === 'line') {
    if (preset === 'scatter') return { ...base, scatterConnect: false }
    return base
  }
  return base
}

export function applyChartPreset(style: FigureStyle, templateId: TemplateId, preset: string): FigureStyle {
  const family = chartFamily(templateId)
  const id = normalizeChartPreset(family, preset)
  if (!id) return style
  return {
    ...style,
    chartPreset: id,
    chartOptions: presetChartOptions(family, id, style),
    seriesChartStyles: {},
  }
}

export function patchChartOptions(style: FigureStyle, patch: ChartOptions): FigureStyle {
  return { ...style, chartOptions: { ...normalizeChartOptions(style.chartOptions), ...patch } }
}

export function patchSeriesChartStyle(style: FigureStyle, key: string, patch: SeriesChartStyle): FigureStyle {
  return {
    ...style,
    seriesChartStyles: {
      ...(style.seriesChartStyles ?? {}),
      [key]: { ...(style.seriesChartStyles?.[key] ?? {}), ...patch },
    },
  }
}

export function groupedBarSeries(sheet: Sheet): { name: string; meanCol: number; errorCol: number }[] {
  const end = sheet.columns.at(-1) === '显著性' ? sheet.columns.length - 1 : sheet.columns.length
  const out: { name: string; meanCol: number; errorCol: number }[] = []
  for (let col = 1; col + 1 < end; col += 2) out.push({ name: sheet.columns[col] || `系列${out.length + 1}`, meanCol: col, errorCol: col + 1 })
  return out.length ? out : [{ name: '对照组', meanCol: 1, errorCol: 2 }, { name: '实验组', meanCol: 3, errorCol: 4 }]
}

export function significanceColumn(sheet: Sheet): number {
  const index = sheet.columns.indexOf('显著性')
  return index >= 0 ? index : Math.min(5, sheet.columns.length - 1)
}

const WIDE_SERIES = new Set<TemplateId>(['radar', 'stacked-bar-total', 'stacked-area', 'normalized-stack'])

export function seriesEditKind(templateId: TemplateId): 'line' | 'wide' | 'grouped-bar' | null {
  if (templateId === 'multi-line-ci') return 'line'
  if (templateId === 'grouped-bar-error') return 'grouped-bar'
  if (WIDE_SERIES.has(templateId)) return 'wide'
  return null
}

const LONG_GROUPS = new Set<TemplateId>(['box-scatter', 'kde-hist', 'raincloud', 'ridge-density', 'ecdf', 'qq-normal'])

export function chartSeriesKeys(templateId: TemplateId, sheet: Sheet): string[] {
  if (templateId === 'multi-line-ci') return []
  if (templateId === 'grouped-bar-error') return groupedBarSeries(sheet).map((item) => item.name)
  if (LONG_GROUPS.has(templateId)) {
    const names: string[] = []
    for (const row of sheet.rows) {
      const name = (row[0] ?? '').trim()
      if (name && !names.includes(name)) names.push(name)
    }
    return names
  }
  if (templateId === 'sankey' || templateId === 'corr-heatmap' || templateId === 'e-critic-heatmap' || templateId === 'cluster-heatmap' || templateId === 'correlation-triangle' || templateId === 'vector-scalar-field' || templateId === 'surface-3d' || templateId === 'surface-contour') {
    return []
  }
  return sheet.columns.slice(1).filter(Boolean)
}

export function addChartSeries(templateId: TemplateId, sheet: Sheet): Sheet {
  if (templateId === 'grouped-bar-error') {
    const name = `系列${groupedBarSeries(sheet).length + 1}`
    const sig = sheet.columns.at(-1) === '显著性'
    const insert = sig ? sheet.columns.length - 1 : sheet.columns.length
    const columns = [...sheet.columns]
    columns.splice(insert, 0, name, `${name}SD`)
    const rows = sheet.rows.map((row, index) => {
      const next = [...row]
      const seed = Number(row[1]) || 10 + index
      next.splice(insert, 0, String(seed), '1.0')
      return next
    })
    return { columns, rows }
  }
  if (!WIDE_SERIES.has(templateId)) return sheet
  const name = `系列${sheet.columns.length}`
  return {
    columns: [...sheet.columns, name],
    rows: sheet.rows.map((row) => [...row, row[row.length - 1] ?? '1']),
  }
}

export function removeChartSeries(templateId: TemplateId, sheet: Sheet, key?: string): Sheet {
  if (templateId === 'grouped-bar-error') {
    const series = groupedBarSeries(sheet)
    if (series.length <= 1) return sheet
    const target = series.find((item) => item.name === key) ?? series[series.length - 1]
    const drop = new Set([target.meanCol, target.errorCol])
    return {
      columns: sheet.columns.filter((_, index) => !drop.has(index)),
      rows: sheet.rows.map((row) => row.filter((_, index) => !drop.has(index))),
    }
  }
  if (!WIDE_SERIES.has(templateId) || sheet.columns.length <= 2) return sheet
  const index = key ? sheet.columns.indexOf(key) : sheet.columns.length - 1
  if (index < 1) return sheet
  return {
    columns: sheet.columns.filter((_, col) => col !== index),
    rows: sheet.rows.map((row) => row.filter((_, col) => col !== index)),
  }
}

export function seriesChartColor(style: FigureStyle, key: string, index: number): string {
  const colors = figureColors(style)
  return style.seriesChartStyles?.[key]?.color || style.seriesColors?.[key] || colors[index % colors.length]
}

export function resolveSeriesChartStyle(style: FigureStyle, key: string, index: number): SeriesChartStyle & { color: string } {
  const matched = Object.keys(style.seriesChartStyles ?? {}).sort((a, b) => b.length - a.length).find((item) => key === item || key.startsWith(`${item} `) || key.startsWith(`${item}×`) || key.startsWith(`${item} ×`))
  const own = style.seriesChartStyles?.[key] ?? (matched ? style.seriesChartStyles?.[matched] : undefined) ?? {}
  const preset = style.chartPreset
  const hollow = preset === 'hollow' || preset === 'scatter'
  return {
    color: seriesChartColor(style, key, index),
    marker: own.marker ?? (preset === 'scatter' ? 'circle' : 'circle'),
    markerSize: own.markerSize ?? style.symbolSize,
    markerFilled: own.markerFilled ?? !hollow,
    edge: own.edge ?? hollow,
    lineWidth: own.lineWidth ?? style.lineWidth,
    lineType: own.lineType ?? (preset === 'dashed' ? 'dashed' : preset === 'dotted' ? 'dotted' : 'solid'),
    showLine: own.showLine ?? preset !== 'scatter',
    opacity: own.opacity ?? style.seriesOpacity / 100,
    hatch: own.hatch ?? resolvedChartOptions(style).hatch,
    arrowHead: own.arrowHead ?? (key.includes('载荷') || key.includes('矢量') ? 'filled' : 'none'),
    arrowSize: own.arrowSize ?? 10,
  }
}

export function hatchDecal(pattern: HatchPattern | undefined) {
  if (!pattern || pattern === 'none') return undefined
  if (pattern === 'dot') return { symbol: 'circle', dashArrayX: [1, 3], dashArrayY: [1, 3], rotation: 0, color: 'rgba(26,26,26,0.35)' }
  if (pattern === 'cross') return { symbol: 'rect', dashArrayX: [1, 4], dashArrayY: [1, 4], rotation: Math.PI / 4, color: 'rgba(26,26,26,0.28)' }
  return {
    symbol: 'rect',
    dashArrayX: [1, 0],
    dashArrayY: [2, 4],
    rotation: pattern === 'backslash' ? -Math.PI / 4 : Math.PI / 4,
    color: 'rgba(26,26,26,0.28)',
  }
}

export function matplotlibHatch(pattern: HatchPattern | undefined): string {
  if (pattern === 'slash') return '///'
  if (pattern === 'backslash') return '\\\\\\'
  if (pattern === 'cross') return 'xx'
  if (pattern === 'dot') return '..'
  return ''
}

type SeriesLike = Record<string, unknown>

function asSeries(value: unknown): SeriesLike[] {
  if (!value) return []
  return (Array.isArray(value) ? value : [value]) as SeriesLike[]
}

export function matchStyleKey(style: FigureStyle, rawName: string): string {
  const raw = resolveSeriesKey(style, rawName)
  const keys = Object.keys(style.seriesChartStyles ?? {}).sort((a, b) => b.length - a.length)
  const hit = keys.find((key) => raw === key || nameStarts(raw, key) || rawName === key || nameStarts(rawName, key))
  return hit ?? raw
}

function nameStarts(name: string, key: string): boolean {
  return name === key || name.startsWith(`${key} `) || name.startsWith(`${key}×`) || name.startsWith(`${key} ×`)
}

function seriesKey(style: FigureStyle, row: SeriesLike): string {
  const id = String(row.id ?? '')
  const name = String(row.name ?? '')
  const raw = id || name
  if (raw.includes('拟合')) return '拟合线'
  return matchStyleKey(style, raw)
}

function ownStyle(style: FigureStyle, key: string): SeriesChartStyle {
  return style.seriesChartStyles?.[key] ?? style.seriesChartStyles?.[matchStyleKey(style, key)] ?? {}
}

export function linePaint(style: FigureStyle, key: string, index: number, fallbackDash?: LineDash) {
  const spec = resolveSeriesChartStyle(style, key, index)
  const own = ownStyle(style, key)
  const lineType = own.lineType ?? fallbackDash ?? spec.lineType ?? 'solid'
  const hidden = lineHidden(lineType, own.showLine ?? spec.showLine)
  return { spec, lineType, hidden, width: hidden ? 0 : (own.lineWidth ?? spec.lineWidth ?? style.lineWidth) }
}

function paintMarker(row: SeriesLike, spec: SeriesChartStyle & { color: string }): SeriesLike {
  const filled = spec.markerFilled !== false
  const itemStyle = { ...((row.itemStyle as object) ?? {}) } as Record<string, unknown>
  itemStyle.color = filled ? spec.color : '#ffffff'
  itemStyle.borderColor = spec.color
  itemStyle.borderWidth = filled && spec.edge !== true ? Number(itemStyle.borderWidth ?? 0) : 1.4
  if (spec.opacity != null) itemStyle.opacity = spec.opacity
  return {
    ...row,
    symbol: echartsMarker(spec.marker),
    symbolSize: spec.markerSize ?? row.symbolSize,
    showSymbol: spec.marker !== 'none',
    itemStyle,
  }
}

function linearFit(points: number[][]): number[][] {
  const xs = points.map((point) => point[0]).filter((value) => Number.isFinite(value))
  const ys = points.map((point) => point[1]).filter((value) => Number.isFinite(value))
  const n = Math.min(xs.length, ys.length)
  if (n < 2) return []
  let sx = 0, sy = 0, sxx = 0, sxy = 0
  for (let i = 0; i < n; i++) {
    sx += xs[i]
    sy += ys[i]
    sxx += xs[i] * xs[i]
    sxy += xs[i] * ys[i]
  }
  const den = n * sxx - sx * sx
  if (!den) return []
  const slope = (n * sxy - sx * sy) / den
  const intercept = (sy - slope * sx) / n
  const min = Math.min(...xs)
  const max = Math.max(...xs)
  return [[min, intercept + slope * min], [max, intercept + slope * max]]
}

function pointOf(value: unknown): number[] | null {
  if (Array.isArray(value) && value.length >= 2 && typeof value[0] === 'number' && typeof value[1] === 'number') return value as number[]
  if (value && typeof value === 'object' && Array.isArray((value as { value?: unknown }).value)) return pointOf((value as { value: unknown }).value)
  return null
}

export function applyChartStyles(option: EChartsOption, style: FigureStyle, templateId: TemplateId): EChartsOption {
  if (templateId === 'multi-line-ci') return option
  const family = chartFamily(templateId)
  const opts = resolvedChartOptions(style)
  const preset = normalizeChartPreset(family, style.chartPreset)
  const source = asSeries(option.series)
  if (!source.length) return option
  let series = source.map((row, index) => {
    const type = String(row.type ?? '')
    if (type === 'radar' && Array.isArray(row.data)) {
      return {
        ...row,
        data: (row.data as SeriesLike[]).map((item, itemIndex) => {
          const name = String(item.name ?? '')
          const itemKey = resolveSeriesKey(style, name) || name
          const itemSpec = resolveSeriesChartStyle(style, itemKey, itemIndex)
          const paint = linePaint(style, itemKey, itemIndex)
          const width = paint.lineType === 'double' ? Math.max(paint.width * 2.2, paint.width + 1.6) : paint.width
          return {
            ...item,
            strokeDash: paint.lineType,
            symbol: (opts.radarMarkers || paint.hidden) ? echartsMarker(itemSpec.marker === 'none' && paint.hidden ? 'circle' : itemSpec.marker) : 'none',
            symbolSize: itemSpec.markerSize,
            lineStyle: { ...((item.lineStyle as object) ?? {}), color: itemSpec.color, width, type: echartsDash(paint.lineType), opacity: itemSpec.opacity },
            itemStyle: { ...((item.itemStyle as object) ?? {}), color: itemSpec.markerFilled === false ? '#ffffff' : itemSpec.color, borderColor: itemSpec.color, borderWidth: itemSpec.markerFilled === false ? 1.4 : 0, opacity: itemSpec.opacity },
            areaStyle: opts.radarFill && !paint.hidden ? { color: itemSpec.color, opacity: 0.12 * (itemSpec.opacity ?? 1) } : undefined,
          }
        }),
      }
    }
    if (type === 'sankey') {
      const all = resolveSeriesChartStyle(style, '流向连线', 0)
      const allPaint = linePaint(style, '流向连线', 0)
      const next: SeriesLike = {
        ...row,
        lineStyle: { ...((row.lineStyle as object) ?? {}), color: opts.sankeyGradient && !style.seriesChartStyles?.['流向连线']?.color ? 'gradient' : (all.color || 'source'), opacity: allPaint.hidden ? 0.04 : (all.opacity ?? 0.35) },
      }
      if (Array.isArray(row.links)) {
        next.links = (row.links as SeriesLike[]).map((link, linkIndex) => {
          const linkKey = `${String(link.source ?? '')}→${String(link.target ?? '')}`
          const linkSpec = style.seriesChartStyles?.[linkKey] ? resolveSeriesChartStyle(style, linkKey, linkIndex) : all
          const linkPaint = style.seriesChartStyles?.[linkKey] ? linePaint(style, linkKey, linkIndex) : allPaint
          return {
            ...link,
            lineStyle: {
              color: style.seriesChartStyles?.[linkKey]?.color || (opts.sankeyGradient && !style.seriesChartStyles?.['流向连线']?.color && !style.seriesChartStyles?.[linkKey]?.color ? undefined : linkSpec.color),
              opacity: linkPaint.hidden ? 0.04 : (linkSpec.opacity ?? all.opacity ?? 0.35),
            },
          }
        })
      }
      const label = { ...((row.label as object) ?? {}) } as Record<string, unknown>
      if (preset === 'labels' || style.chartOptions) label.show = preset !== 'solid' || label.show !== false
      next.label = label
      return next
    }
    if (type === 'heatmap' && templateId === 'corr-heatmap') {
      const grid = style.seriesChartStyles?.['网格描边']
      const paint = linePaint(style, '网格描边', 0)
      const spec = resolveSeriesChartStyle(style, '网格描边', 0)
      const label = { ...((row.label as object) ?? {}) } as Record<string, unknown>
      if (style.chartOptions?.heatLabels != null || preset) label.show = opts.heatLabels
      const itemStyle = { ...((row.itemStyle as object) ?? {}) } as Record<string, unknown>
      if (opts.heatBorder || grid) {
        itemStyle.borderColor = grid?.color || spec.color || '#1A1A1A'
        itemStyle.borderWidth = paint.hidden ? 0 : (grid?.lineWidth ?? (opts.heatBorder ? 1 : spec.lineWidth) ?? 1)
        if (spec.opacity != null && grid) itemStyle.opacity = spec.opacity
      }
      return { ...row, label, itemStyle }
    }
    const key = seriesKey(style, row)
    if (!key || key === '显著性') return row
    const spec = resolveSeriesChartStyle(style, key, index)
    let next: SeriesLike = { ...row }
    if (type === 'bar') {
      const itemStyle = { ...((row.itemStyle as object) ?? {}) } as Record<string, unknown>
      itemStyle.color = spec.color
      if (spec.opacity != null) itemStyle.opacity = spec.opacity
      if (spec.edge) {
        itemStyle.borderWidth = Math.max(1, Number(itemStyle.borderWidth ?? style.barBorderWidth ?? 0))
        itemStyle.borderColor = spec.color
      }
      const decal = hatchDecal(spec.hatch)
      if (decal) itemStyle.decal = decal
      next.itemStyle = itemStyle
      if (opts.showValueLabels) next.label = { ...((row.label as object) ?? {}), show: true }
      if (opts.barLayout === 'stacked' || opts.barLayout === 'percent') next.stack = row.stack || 'chart-stack'
    }
    const ownMarker = ownStyle(style, key).marker
    if (type === 'scatter' || type === 'effectScatter' || (type === 'line' && (family === 'line' || ownMarker || lineHidden(ownStyle(style, key).lineType, ownStyle(style, key).showLine)))) {
      next = paintMarker(next, spec)
    }
    if (type === 'line' || type === 'scatter' || type === 'effectScatter') {
      const lineStyle = { ...((row.lineStyle as object) ?? {}) } as Record<string, unknown>
      const paint = linePaint(style, key, index, (row.lineStyle as { type?: string } | undefined)?.type === 'dashed' ? 'dashed' : undefined)
      if (type === 'line' && family === 'area') {
        lineStyle.width = opts.areaLine && !paint.hidden ? paint.width : 0
        lineStyle.type = echartsDash(paint.lineType)
        lineStyle.color = spec.color
        if (spec.opacity != null) lineStyle.opacity = spec.opacity
        if (row.areaStyle && typeof row.areaStyle === 'object') next.areaStyle = { ...(row.areaStyle as object), opacity: opts.areaOpacity }
        next.lineStyle = lineStyle
        next.strokeDash = paint.lineType
        next.doubleStroke = paint.lineType === 'double' && !paint.hidden
      } else if (type === 'line') {
        lineStyle.width = paint.width
        lineStyle.type = echartsDash(paint.lineType)
        lineStyle.color = spec.color
        if (spec.opacity != null) lineStyle.opacity = spec.opacity
        next.lineStyle = lineStyle
        next.strokeDash = paint.lineType
        next.doubleStroke = paint.lineType === 'double' && !paint.hidden
        if (paint.hidden) {
          next.showSymbol = spec.marker !== 'none'
          if (spec.marker === 'none' || !spec.marker) {
            next.symbol = 'circle'
            next.showSymbol = true
          }
        } else if (spec.marker && spec.marker !== 'circle') {
          next.showSymbol = true
        }
      }
      if (family === 'line' && preset === 'smooth') next.smooth = true
      if (family === 'line' && preset === 'step') next.step = 'middle'
      if (family === 'line' && preset === 'area' && type === 'line') next.areaStyle = { color: spec.color, opacity: 0.16 }
      if (family === 'line' && preset === 'scatter') {
        next.lineStyle = { ...lineStyle, width: 0, opacity: 0 }
        next.showSymbol = true
        next.doubleStroke = false
      }
    }
    if (row.markLine && typeof row.markLine === 'object') {
      const mark = row.markLine as SeriesLike
      const markKey = templateId === 'pareto' ? '80% 参考线' : key
      const paint = linePaint(style, markKey, index, 'dashed')
      const markSpec = resolveSeriesChartStyle(style, markKey, index)
      next.markLine = {
        ...mark,
        lineStyle: { ...((mark.lineStyle as object) ?? {}), color: markSpec.color, width: paint.width || 1, type: echartsDash(paint.lineType), opacity: markSpec.opacity },
        data: Array.isArray(mark.data) ? (mark.data as SeriesLike[]).map((item) => {
          const label = String((item.label as { formatter?: string } | undefined)?.formatter ?? item.name ?? '')
          const itemKey = label.includes('Ⅰ/Ⅱ') ? 'Ⅰ/Ⅱ级' : label.includes('Ⅱ/Ⅲ') ? 'Ⅱ/Ⅲ级' : label.includes('Ⅳ/Ⅴ') ? 'Ⅳ/Ⅴ级' : label.includes('T0') ? 'T0 均值' : markKey
          const itemPaint = linePaint(style, itemKey, index, 'dashed')
          const itemSpec = resolveSeriesChartStyle(style, itemKey, index)
          return { ...item, lineStyle: { ...((item.lineStyle as object) ?? {}), color: itemSpec.color, width: itemPaint.width || 1, type: echartsDash(itemPaint.lineType), opacity: itemSpec.opacity } }
        }) : mark.data,
      }
    }
    if (type === 'boxplot') {
      const paint = linePaint(style, key, index)
      const itemStyle = { ...((row.itemStyle as object) ?? {}) } as Record<string, unknown>
      itemStyle.borderColor = spec.color
      itemStyle.borderWidth = paint.hidden ? 0 : Math.max(spec.edge ? 1.4 : 1, paint.width || 1)
      if (spec.opacity != null) itemStyle.opacity = spec.opacity
      if (spec.color) itemStyle.color = spec.color
      next.itemStyle = itemStyle
    }
    if (type === 'custom' && hatchDecal(spec.hatch) && family === 'bar') {
      next.itemStyle = { ...((row.itemStyle as object) ?? {}), decal: hatchDecal(spec.hatch) }
    }
    return next
  })

  if (family === 'scatter' && (opts.scatterConnect || opts.scatterFit)) {
    const extras: SeriesLike[] = []
    series.forEach((row, index) => {
      if (row.type !== 'scatter' || !row.name) return
      const points = (Array.isArray(row.data) ? row.data : []).map(pointOf).filter((point): point is number[] => Boolean(point))
      if (opts.scatterConnect && points.length > 1) {
        const connectKey = `${String(row.name)}连线`
        const connect = resolveSeriesChartStyle(style, style.seriesChartStyles?.[connectKey] ? connectKey : seriesKey(style, row), index)
        const paint = linePaint(style, style.seriesChartStyles?.[connectKey] ? connectKey : seriesKey(style, row), index)
        extras.push({
          name: connectKey,
          type: 'line',
          data: points,
          showSymbol: false,
          strokeDash: paint.lineType,
          doubleStroke: paint.lineType === 'double' && !paint.hidden,
          lineStyle: { color: connect.color, width: paint.width, type: echartsDash(paint.lineType), opacity: connect.opacity },
          silent: true,
          legendHoverLink: false,
        })
      }
      if (opts.scatterFit) {
        const fit = linearFit(points)
        if (fit.length) {
          const fitKey = `${String(row.name)}拟合`
          const fitSpec = resolveSeriesChartStyle(style, style.seriesChartStyles?.[fitKey] ? fitKey : seriesKey(style, row), index)
          const paint = linePaint(style, style.seriesChartStyles?.[fitKey] ? fitKey : seriesKey(style, row), index, 'dashed')
          extras.push({
            name: fitKey,
            type: 'line',
            data: fit,
            showSymbol: false,
            strokeDash: paint.lineType,
            doubleStroke: paint.lineType === 'double' && !paint.hidden,
            lineStyle: { color: fitSpec.color, width: paint.width, type: echartsDash(paint.lineType), opacity: fitSpec.opacity },
          })
        }
      }
    })
    series = [...series, ...extras]
  }

  if (family === 'histogram' && opts.histDensity === false) {
    series = series.filter((row) => !String(row.name ?? '').includes('核密度') && !String(row.name ?? '').includes('轮廓'))
  }
  if (family === 'histogram' && preset === 'curve') {
    series = series.filter((row) => row.type !== 'bar')
  }
  if (family === 'box' && opts.showPoints === false) {
    series = series.filter((row) => !(row.type === 'scatter' && String(row.name ?? '').includes('观测')))
  }
  if (family === 'box' && opts.showMean === false) {
    series = series.filter((row) => String(row.name ?? '') !== '均值')
  }

  const next: EChartsOption = {
    ...option,
    series: (Array.isArray(option.series) ? series : series[0]) as EChartsOption['series'],
  }
  if (series.some((row) => (row.itemStyle as { decal?: unknown } | undefined)?.decal)) {
    next.aria = { ...(typeof option.aria === 'object' ? option.aria : {}), enabled: true, decal: { show: true } }
  }
  const radar = series.find((row) => row.type === 'radar' && Array.isArray(row.data))
  if (radar && next.legend && !Array.isArray(next.legend) && typeof next.legend === 'object') {
    const data = (radar.data as SeriesLike[]).map((item) => {
      const lineType = String(item.strokeDash ?? 'solid')
      const width = Number((item.lineStyle as { width?: number } | undefined)?.width ?? 1)
      const icon = legendStrokeIcon(lineType, width === 0)
      return icon ? { name: String(item.name ?? ''), icon } : String(item.name ?? '')
    })
    if (data.some((item) => typeof item !== 'string')) next.legend = { ...(next.legend as object), data } as EChartsOption['legend']
  }
  if (opts.barLayout === 'horizontal' && family === 'bar') {
    const xAxis = option.xAxis
    const yAxis = option.yAxis
    const x = Array.isArray(xAxis) ? xAxis[0] : xAxis
    const y = Array.isArray(yAxis) ? yAxis[0] : yAxis
    if (x && y && !Array.isArray(yAxis) && (x as { type?: string }).type === 'category') {
      next.xAxis = { ...(y as object), type: 'value' } as EChartsOption['xAxis']
      next.yAxis = { ...(x as object), type: 'category', inverse: true } as EChartsOption['yAxis']
    }
  }
  return decorateLineStrokes(next, style)
}

export function resolvedChartExport(templateId: TemplateId, sheet: Sheet, style: FigureStyle) {
  const family = chartFamily(templateId)
  const keys = [...new Set([...chartSeriesKeys(templateId, sheet), ...styleElementKeys(templateId, sheet, style)])]
  const series = Object.fromEntries(keys.map((key, index) => [key, resolveSeriesChartStyle(style, key, index)]))
  return {
    family,
    preset: normalizeChartPreset(family, style.chartPreset) ?? '',
    options: resolvedChartOptions(style),
    series,
    markers: Object.fromEntries(keys.map((key, index) => [key, matplotlibMarker(resolveSeriesChartStyle(style, key, index).marker)])),
    dashes: Object.fromEntries(keys.map((key, index) => [key, matplotlibDash(linePaint(style, key, index).lineType)])),
    hatches: Object.fromEntries(keys.map((key, index) => [key, matplotlibHatch(resolveSeriesChartStyle(style, key, index).hatch)])),
  }
}

export function familyIsKnown(value: string): value is ChartFamily {
  return FAMILY_IDS.has(value as ChartFamily)
}
