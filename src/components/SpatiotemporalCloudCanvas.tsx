import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState, type MouseEvent } from 'react'
import {
  PI_CASES_2D,
  PI_CLOUD_CASES,
  PI_DISPLAY_GRID,
  PI_SUMMARY_2D,
} from '../data/piMionetData'
import type { N2CaseId } from '../data/n2ecbmV3Data'

export type CloudField = 'y' | 'qm'
export type CloudLayout = 'matrix' | 'triple'
export type CloudCmap = 'default' | 'viridis' | 'plasma' | 'turbo'

export type SpatiotemporalCloudHandle = {
  exportPng: () => void
}

type Props = {
  field: CloudField
  layout: CloudLayout
  caseId: N2CaseId
  showIsolines: boolean
  cmap: CloudCmap
}

type PanelBox = { x: number; y: number; w: number; h: number; caseId: N2CaseId }
type Point = { x: number; y: number }
type Segment = [Point, Point]
type Rect = { x: number; y: number; w: number; h: number }

const ROW_LABEL: Record<string, [string, string]> = {
  constant: ['constant', '恒流 60 mL/min'],
  cp: ['cp', '恒压 ~500 mL/min'],
  sin120: ['sin120', '正弦 0–120'],
  ld120: ['ld120', '阶跃 0–120'],
}

const VIRIDIS: Array<[number, number, number]> = [
  [68, 1, 84], [72, 36, 117], [65, 68, 135], [53, 95, 141], [42, 120, 142],
  [33, 145, 140], [34, 168, 132], [68, 191, 112], [122, 209, 81], [189, 223, 38], [253, 231, 37],
]
const PLASMA: Array<[number, number, number]> = [
  [13, 8, 135], [75, 3, 161], [125, 3, 168], [168, 34, 150], [203, 70, 121],
  [229, 107, 93], [248, 148, 65], [253, 195, 40], [240, 249, 33],
]
const MAGMA: Array<[number, number, number]> = [
  [0, 0, 4], [28, 16, 68], [79, 18, 123], [129, 37, 129], [181, 54, 122],
  [229, 80, 100], [251, 135, 97], [254, 194, 135], [252, 253, 191],
]
const TURBO: Array<[number, number, number]> = [
  [48, 18, 59], [70, 107, 227], [40, 188, 235], [50, 242, 152], [164, 252, 60],
  [238, 207, 58], [251, 126, 33], [208, 47, 5], [122, 4, 3],
]

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t
}

function sampleStops(stops: Array<[number, number, number]>, t: number): [number, number, number] {
  const x = Math.min(1, Math.max(0, t)) * (stops.length - 1)
  const i = Math.min(stops.length - 2, Math.floor(x))
  const f = x - i
  const a = stops[i]
  const b = stops[i + 1]
  return [lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)]
}

function mainStops(field: CloudField, cmap: CloudCmap) {
  if (cmap === 'viridis') return VIRIDIS
  if (cmap === 'plasma') return PLASMA
  if (cmap === 'turbo') return TURBO
  return field === 'y' ? VIRIDIS : PLASMA
}

function bracket(axis: number[], value: number) {
  if (value <= axis[0]) return { i: 0, f: 0 }
  const last = axis.length - 1
  if (value >= axis[last]) return { i: last - 1, f: 1 }
  let lo = 0
  let hi = last
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (axis[mid] <= value) lo = mid
    else hi = mid
  }
  const span = axis[hi] - axis[lo] || 1
  return { i: lo, f: (value - axis[lo]) / span }
}

function sampleField(grid: number[][], tMin: number, xOverL: number) {
  const tb = bracket(PI_DISPLAY_GRID.tMin, tMin)
  const xb = bracket(PI_DISPLAY_GRID.xOverL, xOverL)
  const v00 = grid[tb.i][xb.i]
  const v10 = grid[tb.i + 1][xb.i]
  const v01 = grid[tb.i][xb.i + 1]
  const v11 = grid[tb.i + 1][xb.i + 1]
  return lerp(lerp(v00, v10, tb.f), lerp(v01, v11, tb.f), xb.f)
}

function fieldOf(caseId: N2CaseId, field: CloudField, which: 'bdf' | 'op') {
  const cloud = PI_CASES_2D[caseId].fields
  if (!cloud) return null
  if (field === 'y') return which === 'bdf' ? cloud.yBdf : cloud.yOp
  return which === 'bdf' ? cloud.qmBdf : cloud.qmOp
}

function errorStats(pred: number[][], truth: number[][]) {
  let max = 0
  let sum = 0
  let n = 0
  for (let ti = 0; ti < pred.length; ti += 1) {
    for (let xi = 0; xi < pred[ti].length; xi += 1) {
      const delta = Math.abs(pred[ti][xi] - truth[ti][xi])
      if (delta > max) max = delta
      sum += delta
      n += 1
    }
  }
  return { max, mean: n ? sum / n : 0 }
}

function dist(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

function paintPanel(
  ctx: CanvasRenderingContext2D,
  box: PanelBox,
  grid: number[][],
  stops: Array<[number, number, number]>,
  vmin: number,
  vmax: number,
  isolines: boolean,
  avoid: Rect | null,
) {
  const scale = ctx.getTransform().a || 1
  const w = Math.max(1, Math.round(box.w * scale))
  const h = Math.max(1, Math.round(box.h * scale))
  const buffer = document.createElement('canvas')
  buffer.width = w
  buffer.height = h
  const bufferCtx = buffer.getContext('2d')
  if (!bufferCtx) return
  const image = bufferCtx.createImageData(w, h)
  for (let py = 0; py < h; py += 1) {
    const xOverL = 1 - (py + 0.5) / h
    for (let px = 0; px < w; px += 1) {
      const tMin = ((px + 0.5) / w) * 300
      const value = sampleField(grid, tMin, xOverL)
      const rgb = sampleStops(stops, (value - vmin) / (vmax - vmin || 1))
      const i = (py * w + px) * 4
      image.data[i] = rgb[0]
      image.data[i + 1] = rgb[1]
      image.data[i + 2] = rgb[2]
      image.data[i + 3] = 255
    }
  }
  bufferCtx.putImageData(image, 0, 0)
  ctx.drawImage(buffer, box.x, box.y, box.w, box.h)
  ctx.strokeStyle = '#334155'
  ctx.lineWidth = 1
  ctx.strokeRect(box.x + 0.5, box.y + 0.5, box.w - 1, box.h - 1)
  if (isolines) drawIsolines(ctx, box, grid, avoid)
}

function collectSegments(box: PanelBox, grid: number[][], level: number): Segment[] {
  const nt = 161
  const nx = 81
  const sample = (it: number, ix: number) => sampleField(grid, (it / (nt - 1)) * 300, ix / (nx - 1))
  const xOf = (it: number) => box.x + (it / (nt - 1)) * box.w
  const yOf = (ix: number) => box.y + (1 - ix / (nx - 1)) * box.h
  const segments: Segment[] = []

  for (let ix = 0; ix < nx - 1; ix += 1) {
    for (let it = 0; it < nt - 1; it += 1) {
      const v00 = sample(it, ix)
      const v10 = sample(it + 1, ix)
      const v11 = sample(it + 1, ix + 1)
      const v01 = sample(it, ix + 1)
      const pts: Point[] = []
      const edge = (a: number, b: number, ax: number, ay: number, bx: number, by: number) => {
        if ((a < level && b >= level) || (b < level && a >= level)) {
          const f = (level - a) / ((b - a) || 1)
          pts.push({ x: lerp(ax, bx, f), y: lerp(ay, by, f) })
        }
      }
      edge(v00, v10, xOf(it), yOf(ix), xOf(it + 1), yOf(ix))
      edge(v10, v11, xOf(it + 1), yOf(ix), xOf(it + 1), yOf(ix + 1))
      edge(v11, v01, xOf(it + 1), yOf(ix + 1), xOf(it), yOf(ix + 1))
      edge(v01, v00, xOf(it), yOf(ix + 1), xOf(it), yOf(ix))
      if (pts.length === 2) {
        segments.push([pts[0], pts[1]])
      } else if (pts.length === 4) {
        const pairs: Array<[number, number]> = dist(pts[0], pts[1]) + dist(pts[2], pts[3]) <= dist(pts[0], pts[2]) + dist(pts[1], pts[3])
          ? [[0, 1], [2, 3]]
          : [[0, 2], [1, 3]]
        for (const [i, j] of pairs) segments.push([pts[i], pts[j]])
      }
    }
  }
  return segments
}

function stitchSegments(segments: Segment[]): Point[][] {
  const unused = segments.map((segment) => [segment[0], segment[1]] as Segment)
  const polylines: Point[][] = []
  const joinTol = 1.6

  while (unused.length) {
    const start = unused.pop()
    if (!start) break
    const line = [start[0], start[1]]
    let grew = true
    while (grew) {
      grew = false
      for (let i = 0; i < unused.length; i += 1) {
        const [a, b] = unused[i]
        if (dist(line[line.length - 1], a) <= joinTol) {
          line.push(b)
        } else if (dist(line[line.length - 1], b) <= joinTol) {
          line.push(a)
        } else if (dist(line[0], a) <= joinTol) {
          line.unshift(b)
        } else if (dist(line[0], b) <= joinTol) {
          line.unshift(a)
        } else {
          continue
        }
        unused.splice(i, 1)
        grew = true
        break
      }
    }
    polylines.push(line)
  }
  return polylines
}

function inside(rect: Rect, point: Point, pad = 0) {
  return point.x >= rect.x - pad && point.x <= rect.x + rect.w + pad && point.y >= rect.y - pad && point.y <= rect.y + rect.h + pad
}

function pickLabel(box: PanelBox, lines: Point[][], avoid: Rect | null): Point | null {
  const ranked = [...lines].sort((a, b) => b.length - a.length)
  for (const line of ranked) {
    if (line.length < 3) continue
    const start = Math.floor(line.length * 0.22)
    const end = Math.max(start + 1, Math.ceil(line.length * 0.78))
    for (let i = start; i < end; i += 1) {
      const point = line[i]
      if (point.x < box.x + 6 || point.x > box.x + box.w - 10) continue
      if (point.y < box.y + 14 || point.y > box.y + box.h - 14) continue
      if (avoid && inside(avoid, point, 10)) continue
      return point
    }
  }
  for (const line of ranked) {
    const point = line[Math.floor(line.length / 2)]
    if (!point) continue
    if (point.x < box.x + 4 || point.x > box.x + box.w - 8) continue
    if (point.y < box.y + 12 || point.y > box.y + box.h - 12) continue
    if (avoid && inside(avoid, point, 6)) continue
    return point
  }
  return null
}

function placeLabel(box: PanelBox, point: Point, text: string, used: Point[]) {
  const width = 28
  let x = point.x + 4
  let y = point.y - 4
  if (x + width > box.x + box.w - 4) x = point.x - width - 2
  if (x < box.x + 3) x = box.x + 3
  for (const prev of used) {
    if (Math.abs(prev.x - x) < 26 && Math.abs(prev.y - y) < 13) y = prev.y + 14
  }
  if (y < box.y + 12) y = box.y + 12
  if (y > box.y + box.h - 4) y = box.y + box.h - 4
  used.push({ x, y })
  return { x, y, text }
}

function drawIsolines(ctx: CanvasRenderingContext2D, box: PanelBox, grid: number[][], avoid: Rect | null) {
  const levels: Array<{ level: number; dash: number[] }> = [
    { level: 20, dash: [6, 4] },
    { level: 50, dash: [] },
    { level: 80, dash: [1.5, 3] },
  ]

  ctx.save()
  ctx.beginPath()
  ctx.rect(box.x, box.y, box.w, box.h)
  ctx.clip()

  const labels: Array<{ text: string; point: Point }> = []
  for (const item of levels) {
    const lines = stitchSegments(collectSegments(box, grid, item.level))
    ctx.save()
    ctx.strokeStyle = '#ffffff'
    ctx.lineWidth = 1.35
    ctx.lineJoin = 'round'
    ctx.lineCap = 'round'
    ctx.setLineDash(item.dash)
    ctx.beginPath()
    for (const line of lines) {
      if (line.length < 2) continue
      ctx.moveTo(line[0].x, line[0].y)
      for (let i = 1; i < line.length; i += 1) ctx.lineTo(line[i].x, line[i].y)
    }
    ctx.stroke()
    ctx.restore()

    const labelAt = pickLabel(box, lines, avoid)
    if (labelAt) labels.push({ text: `${item.level}%`, point: labelAt })
  }
  ctx.restore()

  const used: Point[] = []
  ctx.font = '600 11px "Noto Sans SC", sans-serif'
  ctx.textAlign = 'left'
  for (const item of labels) {
    const placed = placeLabel(box, item.point, item.text, used)
    ctx.lineWidth = 3
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)'
    ctx.fillStyle = '#ffffff'
    ctx.strokeText(placed.text, placed.x, placed.y)
    ctx.fillText(placed.text, placed.x, placed.y)
  }
}

function insetRect(ctx: CanvasRenderingContext2D, box: PanelBox, lines: string[]): Rect {
  ctx.font = '650 11px "Noto Sans SC", sans-serif'
  const width = Math.max(...lines.map((line) => ctx.measureText(line).width)) + 12
  const height = lines.length * 14 + 8
  return {
    x: box.x + box.w - width - 8,
    y: box.y + box.h - height - 8,
    w: width,
    h: height,
  }
}

function drawInset(ctx: CanvasRenderingContext2D, rect: Rect, lines: string[]) {
  ctx.fillStyle = 'rgba(255,255,255,0.94)'
  ctx.strokeStyle = '#94A3B8'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 4)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#0F172A'
  ctx.font = '650 11px "Noto Sans SC", sans-serif'
  ctx.textAlign = 'left'
  lines.forEach((line, index) => ctx.fillText(line, rect.x + 6, rect.y + 16 + index * 14))
}

function drawColorbar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  h: number,
  stops: Array<[number, number, number]>,
  vmin: number,
  vmax: number,
  label: string,
) {
  const w = 14
  for (let py = 0; py < h; py += 1) {
    const t = 1 - py / Math.max(1, h - 1)
    const rgb = sampleStops(stops, t)
    ctx.fillStyle = `rgb(${rgb[0] | 0}, ${rgb[1] | 0}, ${rgb[2] | 0})`
    ctx.fillRect(x, y + py, w, 1)
  }
  ctx.strokeStyle = '#334155'
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1)
  ctx.fillStyle = '#0F172A'
  ctx.font = '11px "Noto Sans SC", sans-serif'
  ctx.textAlign = 'left'
  const ticks = 5
  for (let i = 0; i < ticks; i += 1) {
    const frac = i / (ticks - 1)
    const value = vmax - frac * (vmax - vmin)
    const ty = y + frac * h
    ctx.fillText(value.toFixed(vmax <= 10 ? 1 : 0), x + w + 4, ty + 3)
  }
  ctx.save()
  ctx.translate(x + w + 38, y + h / 2)
  ctx.rotate(-Math.PI / 2)
  ctx.textAlign = 'center'
  ctx.font = '650 12px "Noto Sans SC", sans-serif'
  ctx.fillText(label, 0, 0)
  ctx.restore()
}

function drawAxes(ctx: CanvasRenderingContext2D, box: PanelBox, showX: boolean, showY: boolean) {
  ctx.fillStyle = '#0F172A'
  ctx.font = '11px "Noto Sans SC", sans-serif'
  ctx.strokeStyle = '#334155'
  ctx.lineWidth = 1
  if (showY) {
    ctx.textAlign = 'right'
    for (const tick of [0, 0.5, 1]) {
      const y = box.y + (1 - tick) * box.h
      ctx.beginPath()
      ctx.moveTo(box.x - 4, y)
      ctx.lineTo(box.x, y)
      ctx.stroke()
      ctx.fillText(tick.toFixed(1), box.x - 6, y + 3)
    }
  }
  if (showX) {
    ctx.textAlign = 'center'
    for (const tick of [0, 50, 100, 150, 200, 250, 300]) {
      const x = box.x + (tick / 300) * box.w
      ctx.beginPath()
      ctx.moveTo(x, box.y + box.h)
      ctx.lineTo(x, box.y + box.h + 4)
      ctx.stroke()
      ctx.fillText(String(tick), x, box.y + box.h + 16)
    }
    ctx.fillText('注氮时间 t (min)', box.x + box.w / 2, box.y + box.h + 32)
  }
}

function figureSize(layout: CloudLayout) {
  return layout === 'matrix' ? { w: 1280, h: 1040 } : { w: 1280, h: 560 }
}

function drawFigure(
  ctx: CanvasRenderingContext2D,
  layout: CloudLayout,
  field: CloudField,
  caseId: N2CaseId,
  showIsolines: boolean,
  cmap: CloudCmap,
) {
  const size = figureSize(layout)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, size.w, size.h)
  const stops = mainStops(field, cmap)
  const errMax = field === 'y' ? 6 : 5
  const summary = PI_SUMMARY_2D
  const meanR2 = field === 'y' ? summary.mean_y_ch4_r2 : summary.mean_qm_norm_r2
  const meanRmse = field === 'y' ? summary.mean_y_ch4_rmse_pp : summary.mean_qm_norm_rmse_pp
  const title = field === 'y'
    ? '颗粒煤双孔扩散 ST-PI-MIONet 气相 CH₄ 浓度时空云图零样本对比（101×40 网格）'
    : '颗粒煤双孔扩散 ST-PI-MIONet 微孔残余吸附率时空云图零样本对比（q̄_m / q_40）'
  const subtitle = `全 8 工况均值：R² = ${meanR2.toFixed(4)}，RMSE = ${meanRmse.toFixed(2)} pp | 2D 全场推理 ${summary.timing.mean_op_2d_ms.toFixed(2)} ms vs BDF ${(summary.timing.mean_bdf_s * 1000).toFixed(0)} ms（${summary.timing.speedup_2d_x.toFixed(0)}× 加速）`

  ctx.fillStyle = '#0F172A'
  ctx.textAlign = 'center'
  ctx.font = '700 18px "Noto Sans SC", sans-serif'
  ctx.fillText(title, size.w / 2, 34)
  ctx.font = '13px "Noto Sans SC", sans-serif'
  ctx.fillText(subtitle, size.w / 2, 56)

  const cases = layout === 'matrix' ? PI_CLOUD_CASES : [PI_CLOUD_CASES.includes(caseId) ? caseId : 'constant']
  const panels: PanelBox[] = []
  const left = layout === 'matrix' ? 118 : 78
  const top = 104
  const gapX = 16
  const gapY = layout === 'matrix' ? 28 : 18
  const barSpace = 96
  const plotW = size.w - left - barSpace
  const colW = (plotW - gapX * 2) / 3
  const rows = cases.length
  const plotH = size.h - top - (layout === 'matrix' ? 78 : 70)
  const rowH = (plotH - gapY * (rows - 1)) / rows
  const headers = layout === 'triple'
    ? ['v3 机理 BDF 真值', 'ST-PI-MIONet 零样本预测', '绝对误差 |Δ|']
    : ['v3 机理 BDF 真值', 'ST-PI-MIONet 神经算子零样本预测', '绝对误差 |预测 − 真值| (pp)']

  ctx.font = '700 13px "Noto Sans SC", sans-serif'
  ctx.textAlign = 'center'
  headers.forEach((header, col) => {
    ctx.fillText(header, left + col * (colW + gapX) + colW / 2, top - 12)
  })

  cases.forEach((id, row) => {
    const truth = fieldOf(id, field, 'bdf')
    const pred = fieldOf(id, field, 'op')
    if (!truth || !pred) return
    const err = truth.map((line, ti) => line.map((value, xi) => Math.abs(pred[ti][xi] - value)))
    const metric = field === 'y' ? PI_CASES_2D[id].yCh4 : PI_CASES_2D[id].qmNorm
    const stats = errorStats(pred, truth)
    const y = top + row * (rowH + gapY)
    const boxes: PanelBox[] = [0, 1, 2].map((col) => ({
      x: left + col * (colW + gapX),
      y,
      w: colW,
      h: rowH,
      caseId: id,
    }))
    const predLines = [`R² = ${metric.r2.toFixed(4)}`, `RMSE = ${metric.rmse_pp.toFixed(2)} pp`]
    const errLines = [`Max |Δ| = ${stats.max.toFixed(2)} pp`, `Mean |Δ| = ${stats.mean.toFixed(2)} pp`]
    const predInset = insetRect(ctx, boxes[1], predLines)
    const errInset = insetRect(ctx, boxes[2], errLines)
    paintPanel(ctx, boxes[0], truth, stops, 0, 100, showIsolines, null)
    paintPanel(ctx, boxes[1], pred, stops, 0, 100, showIsolines, predInset)
    paintPanel(ctx, boxes[2], err, [...MAGMA].reverse(), 0, errMax, false, null)
    drawInset(ctx, predInset, predLines)
    drawInset(ctx, errInset, errLines)
    boxes.forEach((box, col) => {
      drawAxes(ctx, box, row === rows - 1, col === 0)
      panels.push(box)
    })
    if (layout === 'matrix') {
      const label = ROW_LABEL[id]
      ctx.save()
      ctx.translate(28, y + rowH / 2)
      ctx.rotate(-Math.PI / 2)
      ctx.fillStyle = '#0F172A'
      ctx.textAlign = 'center'
      ctx.font = '700 12px "Noto Sans SC", sans-serif'
      ctx.fillText(label[0], 0, 0)
      ctx.font = '11px "Noto Sans SC", sans-serif'
      ctx.fillText(label[1], 0, 14)
      ctx.restore()
    }
    if (row === 0 || layout === 'triple') {
      ctx.save()
      ctx.translate(layout === 'matrix' ? 62 : 28, y + rowH / 2)
      ctx.rotate(-Math.PI / 2)
      ctx.fillStyle = '#0F172A'
      ctx.textAlign = 'center'
      ctx.font = '650 12px "Noto Sans SC", sans-serif'
      ctx.fillText('轴向位置 x/L', 0, 0)
      ctx.restore()
    }
  })

  const barX = size.w - 82
  drawColorbar(ctx, barX, top, plotH * 0.52, stops, 0, 100, field === 'y' ? '气相 CH₄ 摩尔分数 (%)' : '微孔残余 CH₄ 吸附率 (%)')
  drawColorbar(ctx, barX, top + plotH * 0.58, plotH * 0.40, [...MAGMA].reverse(), 0, errMax, '绝对误差 |Δ| (pp)')
  return panels
}

export const SpatiotemporalCloudCanvas = forwardRef<SpatiotemporalCloudHandle, Props>(function SpatiotemporalCloudCanvas(
  { field, layout, caseId, showIsolines, cmap },
  ref,
) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const panelsRef = useRef<PanelBox[]>([])
  const [tip, setTip] = useState('')

  const render = useCallback((canvas: HTMLCanvasElement, scale: number) => {
    const size = figureSize(layout)
    canvas.width = Math.round(size.w * scale)
    canvas.height = Math.round(size.h * scale)
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    panelsRef.current = drawFigure(ctx, layout, field, caseId, showIsolines, cmap)
  }, [field, layout, caseId, showIsolines, cmap])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const dpr = Math.max(2, window.devicePixelRatio || 1)
    render(canvas, dpr)
    canvas.style.width = '100%'
    canvas.style.height = 'auto'
  }, [render])

  useImperativeHandle(ref, () => ({
    exportPng: () => {
      const size = figureSize(layout)
      const scale = Math.max(3, 2400 / size.w)
      const canvas = document.createElement('canvas')
      render(canvas, scale)
      canvas.toBlob((blob) => {
        if (!blob) return
        const url = URL.createObjectURL(blob)
        const anchor = document.createElement('a')
        anchor.href = url
        anchor.download = `st-cloud-${field}-${layout}.png`
        anchor.click()
        URL.revokeObjectURL(url)
      }, 'image/png')
    },
  }), [field, layout, render])

  const onMove = (event: MouseEvent<HTMLCanvasElement>) => {
    if (layout !== 'triple') {
      setTip('')
      return
    }
    const canvas = canvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    const size = figureSize(layout)
    const x = ((event.clientX - rect.left) / rect.width) * size.w
    const y = ((event.clientY - rect.top) / rect.height) * size.h
    const panel = panelsRef.current.find((box) => x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h)
    if (!panel) {
      setTip('')
      return
    }
    const id = PI_CLOUD_CASES.includes(caseId) ? caseId : 'constant'
    const truth = fieldOf(id, field, 'bdf')
    const pred = fieldOf(id, field, 'op')
    if (!truth || !pred) return
    const tMin = ((x - panel.x) / panel.w) * 300
    const xOverL = 1 - (y - panel.y) / panel.h
    const bdf = sampleField(truth, tMin, xOverL)
    const op = sampleField(pred, tMin, xOverL)
    setTip(`t ${tMin.toFixed(1)} min · x/L ${xOverL.toFixed(3)} · BDF ${bdf.toFixed(2)}% · ST-PI-MIONet ${op.toFixed(2)}% · |Δ| ${Math.abs(op - bdf).toFixed(2)} pp`)
  }

  return (
    <div className="cloud-canvas-wrap">
      <canvas
        ref={canvasRef}
        data-testid="n2-cloud-canvas"
        className="cloud-canvas"
        onMouseMove={onMove}
        onMouseLeave={() => setTip('')}
      />
      {tip && <p className="cloud-tooltip" data-testid="n2-cloud-tooltip">{tip}</p>}
    </div>
  )
})
