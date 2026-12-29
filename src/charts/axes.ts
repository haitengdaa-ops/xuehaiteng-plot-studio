import type { EChartsOption } from 'echarts'
import type { FigureStyle } from '../types'
import { normalizeStyle } from '../theme/presets'

type AxisLike = Record<string, unknown>

function asAxes(value: unknown): AxisLike[] {
  if (!value) return []
  return (Array.isArray(value) ? value : [value]) as AxisLike[]
}

function minorTickOf(style: FigureStyle) {
  return {
    show: style.minorTick !== 'none',
    splitNumber: style.minorTickSplit,
    length: 3,
    lineStyle: { color: '#2B2B2B', width: Math.max(0.6, style.axisLineWidth * 0.7) },
  }
}

function tickOf(style: FigureStyle, spineOn: boolean) {
  return {
    show: spineOn && style.majorTick !== 'none',
    inside: style.majorTick !== 'out',
    lineStyle: { color: '#2B2B2B', width: Math.max(0.6, style.axisLineWidth * 0.8) },
  }
}

function decorateAxis(axis: AxisLike, style: FigureStyle, spineOn: boolean): AxisLike {
  const type = axis.type
  const next: AxisLike = {
    ...axis,
    axisLine: {
      ...((axis.axisLine as object) ?? {}),
      show: spineOn,
      onZero: false,
      lineStyle: { color: '#2B2B2B', width: style.axisLineWidth },
    },
    axisTick: {
      ...((axis.axisTick as object) ?? {}),
      ...tickOf(style, spineOn),
    },
  }
  if (type === 'value' || type === 'log') next.minorTick = minorTickOf(style)
  return next
}

function oppositeAxis(axis: AxisLike, style: FigureStyle, position: 'top' | 'right'): AxisLike {
  const type = axis.type
  const next: AxisLike = {
    type,
    data: axis.data,
    min: axis.min,
    max: axis.max,
    inverse: axis.inverse,
    position,
    name: '',
    axisLabel: { show: false },
    axisLine: {
      show: true,
      onZero: false,
      lineStyle: { color: '#2B2B2B', width: style.axisLineWidth },
    },
    axisTick: {
      show: style.majorTick !== 'none',
      inside: style.majorTick !== 'out',
      lineStyle: { color: '#2B2B2B', width: Math.max(0.6, style.axisLineWidth * 0.8) },
    },
    splitLine: { show: false },
  }
  if (type === 'value' || type === 'log') next.minorTick = minorTickOf(style)
  return next
}

export function applyCartesianAxes(option: EChartsOption, rawStyle: FigureStyle, dualY = false): EChartsOption {
  const style = normalizeStyle(rawStyle)
  const xAxes = asAxes(option.xAxis)
  const yAxes = asAxes(option.yAxis)
  if (!xAxes.length || !yAxes.length) return option

  // Advanced multiview options own their grid/axis topology. Preserve all original indices.
  if (Array.isArray(option.grid) && option.grid.length > 1) {
    return { ...option,
      xAxis: xAxes.map(axis => decorateAxis(axis, style, style.spines.bottom)),
      yAxis: yAxes.map(axis => decorateAxis(axis, style, style.spines.left)),
    } as EChartsOption
  }
  const nextX = [decorateAxis(xAxes[0], style, style.spines.bottom)]
  if (style.spines.top) nextX.push(oppositeAxis(xAxes[0], style, 'top'))

  const nextY = [decorateAxis(yAxes[0], style, style.spines.left)]
  if (dualY && yAxes[1]) {
    nextY.push(decorateAxis(yAxes[1], style, style.spines.right))
  } else if (style.spines.right) {
    nextY.push(oppositeAxis(yAxes[0], style, 'right'))
  }

  return {
    ...option,
    xAxis: nextX.length === 1 ? nextX[0] : nextX,
    yAxis: nextY.length === 1 ? nextY[0] : nextY,
  } as EChartsOption
}
