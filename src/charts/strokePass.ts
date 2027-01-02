import type { EChartsOption } from 'echarts'
import type { ArrowHead, FigureStyle, LineDash } from '../types'
import { echartsLineDash } from './lineStyles'

type SeriesLike = Record<string, unknown>
type Point = [number, number]

function asSeries(value: unknown): SeriesLike[] {
  if (!value) return []
  return (Array.isArray(value) ? value : [value]) as SeriesLike[]
}

function pointOf(value: unknown, index: number): Point | null {
  if (value == null) return null
  if (typeof value === 'number' && Number.isFinite(value)) return [index, value]
  if (Array.isArray(value)) {
    if (value.length >= 2 && typeof value[0] === 'number' && typeof value[1] === 'number') return [value[0], value[1]]
    if (value.length === 1 && typeof value[0] === 'number') return [index, value[0]]
    return null
  }
  if (typeof value === 'object' && Array.isArray((value as { value?: unknown }).value)) {
    return pointOf((value as { value: unknown }).value, index)
  }
  return null
}

function segmentsOf(data: unknown): Point[][] {
  if (!Array.isArray(data)) return []
  const lines: Point[][] = []
  let current: Point[] = []
  data.forEach((item, index) => {
    const point = pointOf(item, index)
    if (!point) {
      if (current.length) lines.push(current)
      current = []
      return
    }
    current.push(point)
  })
  if (current.length) lines.push(current)
  return lines
}

function offsetSegment(a: number[], b: number[], gap: number): { a: number[]; b: number[] } {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const len = Math.hypot(dx, dy) || 1
  const ox = (-dy / len) * gap
  const oy = (dx / len) * gap
  return { a: [a[0] + ox, a[1] + oy], b: [b[0] + ox, b[1] + oy] }
}

function strokeChildren(
  lines: Point[][],
  api: { coord: (value: number[]) => number[] },
  color: string,
  width: number,
  dash: LineDash | undefined,
  opacity: number,
  gap: number,
) {
  const children: Record<string, unknown>[] = []
  const lineDash = echartsLineDash(dash)
  for (const line of lines) {
    for (let i = 1; i < line.length; i++) {
      const a = api.coord(line[i - 1])
      const b = api.coord(line[i])
      const shifted = gap ? offsetSegment(a, b, gap) : { a, b }
      children.push({
        type: 'line',
        shape: { x1: shifted.a[0], y1: shifted.a[1], x2: shifted.b[0], y2: shifted.b[1] },
        style: { stroke: color, lineWidth: width, lineDash, opacity },
      })
    }
  }
  return children
}

function headPolygon(tip: number[], from: number[], size: number): number[][] {
  const dx = tip[0] - from[0]
  const dy = tip[1] - from[1]
  const len = Math.hypot(dx, dy) || 1
  const ux = dx / len
  const uy = dy / len
  const px = -uy
  const py = ux
  const back = size
  const half = size * 0.46
  return [
    tip,
    [tip[0] - ux * back + px * half, tip[1] - uy * back + py * half],
    [tip[0] - ux * back - px * half, tip[1] - uy * back - py * half],
  ]
}

function arrowChildren(
  ends: number[][],
  api: { coord: (value: number[]) => number[] },
  head: ArrowHead,
  size: number,
  color: string,
  width: number,
  opacity: number,
) {
  if (head === 'none') return []
  const children: Record<string, unknown>[] = []
  const draw = (tip: number[], from: number[]) => {
    if (head === 'open') {
      const poly = headPolygon(tip, from, size)
      children.push({
        type: 'polyline',
        shape: { points: [poly[1], poly[0], poly[2]] },
        style: { stroke: color, lineWidth: Math.max(1, width), fill: 'none', opacity },
      })
      return
    }
    const poly = headPolygon(tip, from, head === 'triangle' ? size * 1.15 : size)
    children.push({
      type: 'polygon',
      shape: { points: poly },
      style: {
        fill: color,
        stroke: color,
        lineWidth: head === 'triangle' ? Math.max(1, width * 0.6) : 0,
        opacity,
      },
    })
  }
  for (const end of ends) {
    if (end.length < 4) continue
    const from = api.coord([end[0], end[1]])
    const tip = api.coord([end[2], end[3]])
    draw(tip, from)
    if (head === 'double') draw(from, tip)
  }
  return children
}

function companion(row: SeriesLike, kind: 'double' | 'arrow'): SeriesLike | null {
  const color = String((row.lineStyle as { color?: string } | undefined)?.color ?? (row.itemStyle as { color?: string } | undefined)?.color ?? '#1A1A1A')
  const width = Number((row.lineStyle as { width?: number } | undefined)?.width ?? 1.4)
  const opacity = Number((row.lineStyle as { opacity?: number } | undefined)?.opacity ?? 1)
  const dash = (row.strokeDash as LineDash | undefined) ?? 'solid'
  if (kind === 'double') {
    const lines = segmentsOf(row.data)
    if (!lines.length || width <= 0) return null
    return {
      name: '',
      type: 'custom',
      silent: true,
      clip: true,
      legendHoverLink: false,
      xAxisIndex: row.xAxisIndex ?? 0,
      yAxisIndex: row.yAxisIndex ?? 0,
      data: [0],
      z: Number(row.z ?? 4) + 1,
      renderItem: (_params: unknown, api: { coord: (value: number[]) => number[] }) => ({
        type: 'group',
        children: strokeChildren(lines, api, color, Math.max(1, width * 0.72), dash, opacity, Math.max(1.6, width + 1.1)),
      }),
    }
  }
  const ends = Array.isArray(row.arrowEnds) ? row.arrowEnds as number[][] : []
  const head = (row.arrowHead as ArrowHead | undefined) ?? 'filled'
  const size = Number(row.arrowSize ?? 10)
  if (!ends.length || head === 'none') return null
  return {
    name: '',
    type: 'custom',
    silent: true,
    clip: true,
    legendHoverLink: false,
    xAxisIndex: row.xAxisIndex ?? 0,
    yAxisIndex: row.yAxisIndex ?? 0,
    data: [0],
    z: Number(row.z ?? 5) + 2,
    renderItem: (_params: unknown, api: { coord: (value: number[]) => number[] }) => ({
      type: 'group',
      children: arrowChildren(ends, api, head, size, color, width || 1.2, opacity || 1),
    }),
  }
}

export function legendStrokeIcon(kind: unknown, hidden = false): string | undefined {
  if (kind === 'double') return 'path://M1,3 L22,3 L22,5 L1,5 Z M1,9 L22,9 L22,11 L1,11 Z'
  if (hidden || kind === 'none') return 'circle'
  if (kind === 'dashed') return 'path://M1,6 L7,6 L7,8 L1,8 Z M10,6 L16,6 L16,8 L10,8 Z M19,6 L22,6 L22,8 L19,8 Z'
  if (kind === 'dotted') return 'path://M2,6 L4,6 L4,8 L2,8 Z M7,6 L9,6 L9,8 L7,8 Z M12,6 L14,6 L14,8 L12,8 Z M17,6 L19,6 L19,8 L17,8 Z'
  if (kind === 'dashdot') return 'path://M1,6 L9,6 L9,8 L1,8 Z M12,6 L14,6 L14,8 L12,8 Z M17,6 L22,6 L22,8 L17,8 Z'
  return undefined
}

function legendIcon(row: SeriesLike): string | undefined {
  const hidden = Number((row.lineStyle as { width?: number } | undefined)?.width ?? 1) === 0
  return legendStrokeIcon(row.doubleStroke ? 'double' : row.strokeDash, hidden)
}

export function decorateLineStrokes(option: EChartsOption, _style: FigureStyle): EChartsOption {
  const source = asSeries(option.series)
  if (!source.length) return option
  const series: SeriesLike[] = []
  for (const row of source) {
    series.push(row)
    if (row.type === 'line' && row.doubleStroke) {
      const extra = companion(row, 'double')
      if (extra) series.push(extra)
    }
    if (row.arrowEnds && row.strokeDash !== 'none' && Number((row.lineStyle as { width?: number } | undefined)?.width ?? 1) > 0) {
      const extra = companion(row, 'arrow')
      if (extra) series.push(extra)
    }
  }
  const next: EChartsOption = {
    ...option,
    series: (Array.isArray(option.series) ? series : series[0]) as EChartsOption['series'],
  }
  const legend = option.legend
  if (legend && !Array.isArray(legend) && typeof legend === 'object') {
    const named = series.filter((row) => row.name && row.legendHoverLink !== false)
    const data = named.map((row) => {
      const icon = legendIcon(row)
      return icon ? { name: String(row.name), icon } : String(row.name)
    })
    if (data.some((item) => typeof item !== 'string')) {
      next.legend = { ...(legend as object), data } as EChartsOption['legend']
    }
  }
  return next
}
