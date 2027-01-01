import type { EChartsOption } from 'echarts'
import type { ChartTextTarget, ElementTextStyle, FigureStyle } from '../types'

export const TEXT_TARGET_LABEL: Record<ChartTextTarget, string> = {
  title: '图标题',
  xAxisName: 'X 轴标题',
  yAxisName: 'Y 轴标题',
  xAxisTicks: 'X 轴刻度数字',
  yAxisTicks: 'Y 轴刻度数字',
  legend: '图例文字',
  dataLabels: '数据数值标签',
  significance: '显著性标注',
}

export const ELEMENT_FONT_CHOICES = [
  { id: 'inherit', name: '继承全局', value: '' },
  { id: 'times', name: 'Times New Roman', value: '"Times New Roman", Times, serif' },
  { id: 'arial', name: 'Arial', value: 'Arial, sans-serif' },
  { id: 'helvetica', name: 'Helvetica', value: 'Helvetica, Arial, sans-serif' },
  { id: 'songti', name: '宋体', value: '"Songti SC", SimSun, serif' },
  { id: 'heiti', name: '黑体', value: 'SimHei, "Heiti SC", sans-serif' },
  { id: 'yahei', name: '微软雅黑', value: '"Microsoft YaHei", "PingFang SC", sans-serif' },
] as const

export const TEXT_SWATCHES = ['#111827', '#374151', '#1D4ED8', '#DC2626', '#047857', '#7C3AED']

type AxisLike = Record<string, unknown>

export function elementStyle(style: FigureStyle, target: ChartTextTarget): ElementTextStyle {
  return style.elementStyles?.[target] ?? {}
}

export function targetFontSize(style: FigureStyle, target: ChartTextTarget, fallback: number): number {
  const size = elementStyle(style, target).fontSize
  return Number.isFinite(size) ? Math.min(32, Math.max(8, Math.round(size as number))) : fallback
}

export function targetText(style: FigureStyle, target: 'title' | 'xAxisName' | 'yAxisName', fallback: string): string {
  const text = elementStyle(style, target).text
  return text === undefined ? fallback : text
}

function textPaint(style: FigureStyle, target: ChartTextTarget, fallbackSize: number) {
  const own = elementStyle(style, target)
  const paint: Record<string, unknown> = {}
  if (own.fontFamily) paint.fontFamily = own.fontFamily
  if (own.fontSize !== undefined) paint.fontSize = targetFontSize(style, target, fallbackSize)
  if (own.fontWeight) paint.fontWeight = own.fontWeight
  if (own.fontStyle) paint.fontStyle = own.fontStyle
  if (own.color) paint.color = own.color
  return paint
}

export function formatChartNumber(value: unknown, own: ElementTextStyle): string {
  const raw = typeof value === 'number' ? value : Number(String(value).replace(/,/g, ''))
  if (!Number.isFinite(raw)) return String(value ?? '')
  const kind = own.numberFormat ?? 'auto'
  const decimals = own.decimals
  const digits = decimals === undefined || decimals === 'auto' ? undefined : decimals
  if (kind === 'scientific') return raw.toExponential(digits ?? 1)
  if (kind === 'percent') return `${raw.toFixed(digits ?? 1)}%`
  if (kind === 'thousands') {
    return raw.toLocaleString('en-US', {
      minimumFractionDigits: digits ?? 0,
      maximumFractionDigits: digits ?? 2,
    })
  }
  if (kind === 'fixed' || digits !== undefined) return raw.toFixed(digits ?? 2)
  return String(value)
}

function needsNumberFormat(own: ElementTextStyle): boolean {
  return Boolean((own.numberFormat && own.numberFormat !== 'auto') || (own.decimals !== undefined && own.decimals !== 'auto'))
}

function asList(value: unknown): AxisLike[] {
  if (!value) return []
  return (Array.isArray(value) ? value : [value]) as AxisLike[]
}

function decorateAxis(
  axis: AxisLike,
  style: FigureStyle,
  nameTarget: 'xAxisName' | 'yAxisName' | null,
  tickTarget: 'xAxisTicks' | 'yAxisTicks',
): AxisLike {
  const ownTicks = elementStyle(style, tickTarget)
  const namePaint = nameTarget ? textPaint(style, nameTarget, style.fontSize + 1) : {}
  const tickPaint = textPaint(style, tickTarget, style.fontSize)
  const axisLabel = { ...((axis.axisLabel as object) ?? {}), ...tickPaint, triggerEvent: true }
  if (ownTicks.rotate !== undefined) (axisLabel as AxisLike).rotate = ownTicks.rotate
  if (needsNumberFormat(ownTicks)) {
    (axisLabel as AxisLike).formatter = (value: string | number) => formatChartNumber(value, ownTicks)
  }
  const fallbackName = String(axis.name ?? '')
  const nameHidden = nameTarget === 'xAxisName' ? style.showXAxisName === false : nameTarget === 'yAxisName' ? style.showYAxisName === false : false
  const name = nameHidden
    ? ''
    : !nameTarget || fallbackName === ''
      ? fallbackName
      : targetText(style, nameTarget, fallbackName)
  const ticksHidden = tickTarget === 'xAxisTicks' ? axis.position !== 'top' && style.showXTicks === false : axis.position !== 'right' && style.showYTicks === false
  if (ticksHidden) (axisLabel as AxisLike).show = false
  const axisTick = { ...((axis.axisTick as object) ?? {}) } as AxisLike
  if (ticksHidden) axisTick.show = false
  return {
    ...axis,
    triggerEvent: true,
    name,
    nameTextStyle: { ...((axis.nameTextStyle as object) ?? {}), ...namePaint },
    axisLabel,
    axisTick,
  }
}

function decorateSeries(series: unknown, style: FigureStyle): unknown {
  if (!series) return series
  const list = Array.isArray(series) ? series : [series]
  const paint = textPaint(style, 'dataLabels', style.fontSize)
  const own = elementStyle(style, 'dataLabels')
  const next = list.map((item) => {
    const row = item as AxisLike
    const label: Record<string, unknown> = { ...((row.label as object) ?? {}), ...paint }
    if (needsNumberFormat(own)) {
      label.formatter = (params: { value?: unknown; data?: unknown }) => {
        const value = Array.isArray(params.value) ? params.value[params.value.length - 1] : params.value ?? params.data
        return formatChartNumber(value, own)
      }
    }
    return { ...row, label }
  })
  return Array.isArray(series) ? next : next[0]
}

export function applyElementStyles(option: EChartsOption, style: FigureStyle): EChartsOption {
  const titlePaint = textPaint(style, 'title', style.titleSize)
  const titleText = targetText(style, 'title', style.title)
  const rawTitle = option.title
    ? {
        ...(Array.isArray(option.title) ? option.title[0] : option.title),
        triggerEvent: true,
        text: elementStyle(style, 'title').text !== undefined
          ? titleText
          : (titleText || (Array.isArray(option.title) ? option.title[0]?.text : option.title.text)),
        textStyle: {
          ...((Array.isArray(option.title) ? option.title[0]?.textStyle : option.title.textStyle) ?? {}),
          ...titlePaint,
        },
      }
    : titleText
      ? { text: titleText, left: 'center', top: 6, triggerEvent: true, textStyle: titlePaint }
      : option.title
  const positionedTitle = rawTitle && style.titlePosition
    ? {
        ...(Array.isArray(rawTitle) ? rawTitle[0] : rawTitle),
        left: `${style.titlePosition.leftPct}%`,
        top: `${style.titlePosition.topPct}%`,
        right: undefined,
        bottom: undefined,
        textAlign: 'left' as const,
      }
    : rawTitle
  const resolvedTitle = positionedTitle && typeof positionedTitle === 'object' && !Array.isArray(positionedTitle)
    ? positionedTitle as AxisLike
    : null
  const titleVisible = style.showTitle !== false && Boolean(titleText || resolvedTitle?.text || resolvedTitle?.subtext)
  const title = titleVisible ? positionedTitle : { show: false }

  const xAxes = asList(option.xAxis).map((axis, index) => decorateAxis(axis, style, index === 0 ? 'xAxisName' : null, 'xAxisTicks'))
  const yAxes = asList(option.yAxis).map((axis, index) => decorateAxis(axis, style, index === 0 ? 'yAxisName' : null, 'yAxisTicks'))

  const legendPaint = textPaint(style, 'legend', style.fontSize)
  const legendBase = option.legend
    ? {
        ...(Array.isArray(option.legend) ? option.legend[0] : option.legend),
        selectedMode: false,
        triggerEvent: true,
        textStyle: {
          ...(((Array.isArray(option.legend) ? option.legend[0] : option.legend) as AxisLike)?.textStyle as object ?? {}),
          ...legendPaint,
        },
      }
    : option.legend
  const legend = legendBase && style.legendDrag && (legendBase as AxisLike).show !== false
    ? {
        ...(legendBase as AxisLike),
        left: `${style.legendDrag.leftPct}%`,
        top: `${style.legendDrag.topPct}%`,
        right: undefined,
        bottom: undefined,
      }
    : legendBase

  return {
    ...option,
    title,
    xAxis: xAxes.length === 0 ? option.xAxis : xAxes.length === 1 ? xAxes[0] : xAxes,
    yAxis: yAxes.length === 0 ? option.yAxis : yAxes.length === 1 ? yAxes[0] : yAxes,
    legend,
    series: decorateSeries(option.series, style),
  } as EChartsOption
}

export function patchElementStyle(
  style: FigureStyle,
  target: ChartTextTarget,
  patch: ElementTextStyle,
): FigureStyle {
  return {
    ...style,
    elementStyles: {
      ...(style.elementStyles ?? {}),
      [target]: { ...(style.elementStyles?.[target] ?? {}), ...patch },
    },
  }
}

export function clearElementStyle(style: FigureStyle, target: ChartTextTarget): FigureStyle {
  const next = { ...(style.elementStyles ?? {}) }
  delete next[target]
  return { ...style, elementStyles: next }
}
