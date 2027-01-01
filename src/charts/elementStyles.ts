import type { EChartsOption } from 'echarts'
import type { ChartTextTarget, ElementTextStyle, FigureStyle } from '../types'
import { titleAnchor, titleContent, titleLines } from './titleLayout'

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
  const paint: Record<string, unknown> = {fontFamily:style.fontFamily}
  if (own.fontFamily) paint.fontFamily = own.fontFamily
  if (own.fontSize !== undefined) paint.fontSize = targetFontSize(style, target, fallbackSize)
  if (own.fontWeight) paint.fontWeight = own.fontWeight
  if (own.fontStyle) paint.fontStyle = own.fontStyle
  if (own.color) paint.color = own.color
  return paint
}

export function numberStyle(style: FigureStyle,target:ChartTextTarget): ElementTextStyle {
  const own=elementStyle(style,target)
  return {...own,decimals:own.decimals??style.numberDecimals??2}
}
export function displayDecimals(style:FigureStyle,target:ChartTextTarget='dataLabels'):number {
  const digits=numberStyle(style,target).decimals
  return typeof digits==='number'?digits:2
}
export function formatDataNumber(value: unknown, style: FigureStyle): string {
  return formatChartNumber(value, numberStyle(style, 'dataLabels'))
}
export function formatChartNumber(value: unknown, own: ElementTextStyle = {}): string {
  if(value==null||typeof value==='string'&&!value.trim())return ''
  if(typeof value!=='number'&&typeof value!=='string')return String(value)
  const raw = typeof value === 'number' ? value : Number(value.replace(/,/g, ''))
  if (!Number.isFinite(raw)) return String(value ?? '')
  const kind = own.numberFormat ?? 'auto'
  const decimals = own.decimals ?? 2
  const digits = decimals === undefined || decimals === 'auto' ? undefined : decimals
  if (kind === 'scientific') return raw.toExponential(digits ?? 2)
  if (kind === 'percent') return `${raw.toFixed(digits ?? 2)}%`
  if (kind === 'thousands') {
    return raw.toLocaleString('en-US', {
      minimumFractionDigits: digits ?? 2,
      maximumFractionDigits: digits ?? 2,
    })
  }
  if (kind === 'fixed' || digits !== undefined) return (Math.abs(raw)<.5*10**-(digits??2)?0:raw).toFixed(digits ?? 2)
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
  const ownTicks = numberStyle(style, tickTarget)
  const namePaint = nameTarget ? textPaint(style, nameTarget, style.fontSize + 1) : {}
  const tickPaint = textPaint(style, tickTarget, style.fontSize)
  const axisLabel = { ...((axis.axisLabel as object) ?? {}), ...tickPaint, triggerEvent: true }
  if (ownTicks.rotate !== undefined) (axisLabel as AxisLike).rotate = ownTicks.rotate
  // Category/date labels and custom index-to-category formatters are semantic, not numeric.
  if ((axis.type==='value'||axis.type==='log') && !(axisLabel as AxisLike).formatter && needsNumberFormat(ownTicks)) {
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
  const own = numberStyle(style, 'dataLabels')
  const next = list.map((item) => {
    const row = item as AxisLike
    const label: Record<string, unknown> = { ...((row.label as object) ?? {}), ...paint }
    if (needsNumberFormat(own) && !label.formatter && row.name!=='显著性' && row.type!=='sankey') {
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
  const baseTitle=Array.isArray(option.title)?option.title[0]:option.title
  const main=titleContent(style)
  const subtitle=style.subtitle || baseTitle?.subtext || ''
  const anchor=titleAnchor(style)
  const titleVisible=style.showTitle!==false && Boolean(main||subtitle)
  const title=titleVisible ? {
    ...baseTitle, show:true, triggerEvent:true, padding:0,
    text:titleLines(main,style), subtext:titleLines(subtitle,style),
    textStyle:{fontFamily:style.fontFamily,fontSize:style.titleSize,color:'#1A1A1A',...baseTitle?.textStyle,...titlePaint},
    subtextStyle:{...baseTitle?.subtextStyle,fontFamily:style.fontFamily},
    ...(anchor?{left:`${anchor.leftPct}%`,top:`${anchor.topPct}%`,right:undefined,bottom:undefined,textAlign:'left' as const}:{left:'center',top:6,textAlign:'center' as const}),
  } : {show:false}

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

  const visualMaps=asList(option.visualMap).map(v=>({...v,textStyle:{...((v.textStyle as object)??{}),fontFamily:style.fontFamily},...(v.type!=='piecewise'&&v.formatter===undefined?{precision:displayDecimals(style),formatter:(value:number)=>formatChartNumber(value,numberStyle(style,'dataLabels'))}:{})}))
  return {
    ...option,
    textStyle:{...option.textStyle,fontFamily:style.fontFamily},
    ...(visualMaps.length?{visualMap:Array.isArray(option.visualMap)?visualMaps:visualMaps[0]}:{}),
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
