import type { EChartsType } from './echartsSetup'
import type { ChartTextTarget } from '../types'

type ChartAccess = {
  getWidth: () => number
  getHeight: () => number
  getModel: () => {
    getComponent: (name: string, index?: number) => { get?: (key: string) => unknown; coordinateSystem?: { getRect?: () => { x: number; y: number; width: number; height: number } } } | undefined
  }
  getViewOfComponentModel: (model: unknown) => {
    group?: {
      getBoundingRect: () => { x: number; y: number; width: number; height: number }
      transformCoordToGlobal?: (x: number, y: number) => number[]
    }
  } | undefined
}

function access(chart: EChartsType): ChartAccess {
  return chart as unknown as ChartAccess
}

type ZrTarget = {
  type?: string
  parent?: ZrTarget | null
  style?: { text?: string }
}

function isTextNode(target: ZrTarget | null | undefined): boolean {
  let node = target ?? null
  while (node) {
    if (node.type === 'text' || node.type === 'tspan') return true
    node = node.parent ?? null
  }
  return false
}

export function isGraphicNode(target: ZrTarget | null | undefined): boolean {
  let node = target ?? null
  while (node) {
    if (node.type === 'text' || node.type === 'tspan') return false
    if (node.type === 'rect' || node.type === 'path' || node.type === 'circle' || node.type === 'polygon' || node.type === 'sector' || node.type === 'polyline') {
      return true
    }
    node = node.parent ?? null
  }
  return false
}

function gridRect(chart: EChartsType): { x: number; y: number; width: number; height: number } | null {
  try {
    const grid = access(chart).getModel().getComponent('grid', 0)
    return grid?.coordinateSystem?.getRect?.() ?? null
  } catch {
    return null
  }
}

export function legendRect(chart: EChartsType): { x: number; y: number; width: number; height: number } | null {
  try {
    const api = access(chart)
    const legend = api.getModel().getComponent('legend', 0)
    if (!legend || legend.get?.('show') === false) return null
    const view = api.getViewOfComponentModel(legend)
    const rect = view?.group?.getBoundingRect()
    if (!rect || !view?.group) return null
    const point = view.group.transformCoordToGlobal ? view.group.transformCoordToGlobal(rect.x, rect.y) : [rect.x, rect.y]
    return { x: point[0], y: point[1], width: Math.max(rect.width, 24), height: Math.max(rect.height, 16) }
  } catch {
    return null
  }
}

export function titleRect(chart: EChartsType): { x: number; y: number; width: number; height: number } | null {
  try {
    const api = access(chart)
    const title = api.getModel().getComponent('title', 0)
    if (!title) return null
    const view = api.getViewOfComponentModel(title)
    const rect = view?.group?.getBoundingRect()
    if (!rect || !view?.group) return null
    const point = view.group.transformCoordToGlobal ? view.group.transformCoordToGlobal(rect.x, rect.y) : [rect.x, rect.y]
    return { x: point[0], y: point[1], width: Math.max(rect.width, 24), height: Math.max(rect.height, 16) }
  } catch {
    return null
  }
}

export function dragTargetAt(
  chart: EChartsType,
  offsetX: number,
  offsetY: number,
): 'legend' | 'title' | null {
  const legend = legendRect(chart)
  if (legend && inside(legend, offsetX, offsetY, 10)) return 'legend'
  const title = titleRect(chart)
  if (title && inside(title, offsetX, offsetY, 8)) return 'title'
  return null
}

function inside(rect: { x: number; y: number; width: number; height: number }, x: number, y: number, pad = 4): boolean {
  return x >= rect.x - pad && x <= rect.x + rect.width + pad && y >= rect.y - pad && y <= rect.y + rect.height + pad
}

export function targetFromChartEvent(params: {
  componentType?: string
  targetType?: string
  componentIndex?: number
  seriesName?: string
  event?: { target?: ZrTarget }
}): ChartTextTarget | null {
  if (params.componentType === 'title') return 'title'
  if (params.componentType === 'legend') return 'legend'
  if (params.componentType === 'xAxis') return params.targetType === 'axisName' ? 'xAxisName' : 'xAxisTicks'
  if (params.componentType === 'yAxis') return params.targetType === 'axisName' ? 'yAxisName' : 'yAxisTicks'
  if (params.componentType === 'series' && (params as { seriesName?: string }).seriesName === '显著性') return 'significance'
  if (params.componentType === 'series' && isTextNode(params.event?.target)) {
    const text = String(params.event?.target?.style?.text ?? '')
    if (text === '*' || text === '**' || text === '***' || text === 'ns') return 'significance'
    return 'dataLabels'
  }
  return null
}

export function hitChartText(
  chart: EChartsType,
  offsetX: number,
  offsetY: number,
  zrTarget?: ZrTarget | null,
  showLabels = true,
): ChartTextTarget | null {
  const legend = legendRect(chart)
  if (legend && inside(legend, offsetX, offsetY, 10)) return 'legend'
  const title = titleRect(chart)
  if (title && inside(title, offsetX, offsetY, 8)) return 'title'
  const mark = String(zrTarget?.style?.text ?? '')
  if (mark === '*' || mark === '**' || mark === '***' || mark === 'ns') return 'significance'

  const grid = gridRect(chart)
  const textHit = isTextNode(zrTarget)
  if (!grid) {
    if (textHit && offsetY < access(chart).getHeight() * 0.18) return 'title'
    return null
  }

  if (offsetY < grid.y - 2 && offsetY >= 0 && offsetX > 8 && offsetX < access(chart).getWidth() - 8) {
    if (legend && inside(legend, offsetX, offsetY, 10)) return 'legend'
    return 'title'
  }
  if (
    showLabels &&
    textHit &&
    offsetX >= grid.x &&
    offsetX <= grid.x + grid.width &&
    offsetY >= grid.y &&
    offsetY <= grid.y + grid.height
  ) {
    return 'dataLabels'
  }
  if (offsetY > grid.y + grid.height && offsetX >= grid.x - 12 && offsetX <= grid.x + grid.width + 12) {
    const remain = Math.max(24, access(chart).getHeight() - (grid.y + grid.height))
    if (offsetY <= grid.y + grid.height + remain * 0.58) return 'xAxisTicks'
    return 'xAxisName'
  }
  if (offsetX < grid.x && offsetY >= grid.y - 6 && offsetY <= grid.y + grid.height + 6) {
    if (offsetX >= Math.max(0, grid.x - 52)) return 'yAxisTicks'
    return 'yAxisName'
  }
  if (textHit && offsetX < grid.x) return offsetX < Math.max(0, grid.x - 48) ? 'yAxisName' : 'yAxisTicks'
  if (textHit && offsetY > grid.y + grid.height) return 'xAxisTicks'
  return null
}
