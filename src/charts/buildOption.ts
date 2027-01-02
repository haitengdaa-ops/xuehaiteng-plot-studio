import { formatDataNumber } from './elementStyles'
import { lineSeriesKeys, lineUsesDualAxis, resolveSeriesLineStyle, seriesColor, visibleLineSeries } from './lineStyles'
import { formatPlotlyNumbers } from './numberPresentation'
import type { EChartsOption } from 'echarts'
import { isAdvancedChart, advancedOption } from './advancedCharts'
import { scientificLayout, scientificSceneGeometry, scientificColorbar } from './plotlyLayout'
import {
  boxStats,
  gaussianKde,
  linearRegression,
  mean,
  parseNumber,
  pearson,
} from '../engine/stats'
import { DIVERGING, figureColors, plotlyColorscale } from '../theme/palettes'
import type { FigureStyle, Sheet, TemplateId } from '../types'
import { cartesianLayout, legendOption, legendSlot, niceAxisMax, titleBand } from './layout'
import { groupedBarSeries, linePaint, resolvedChartOptions, resolveSeriesChartStyle, significanceColumn } from './chartStyles'
import { echartsLineDash, plotlyDash } from './lineStyles'

function colorsOf(style: FigureStyle): string[] {
  return figureColors(style)
}

function axisCommon(style: FigureStyle) {
  return {
    triggerEvent: true,
    axisLine: { lineStyle: { color: '#2B2B2B', width: 0.9 } },
    axisTick: {
      show: true,
      inside: style.tickDirection === 'in',
      lineStyle: { color: '#2B2B2B' },
    },
    axisLabel: { color: '#1A1A1A', fontSize: style.fontSize, fontFamily: style.fontFamily, triggerEvent: true },
    nameTextStyle: { color: '#1A1A1A', fontSize: style.fontSize + 1, fontFamily: style.fontFamily },
    splitLine: {
      show: style.showGrid,
      lineStyle: { color: '#D9D9D9', type: 'dotted' as const },
    },
  }
}

function titleBlock(style: FigureStyle): EChartsOption['title'] {
  if (!style.title && !style.subtitle) return undefined
  return {
    text: style.title,
    subtext: style.subtitle,
    triggerEvent: true,
    left: 'center',
    top: 6,
    textStyle: {
      fontSize: style.titleSize,
      fontWeight: 650,
      color: '#1A1A1A',
      fontFamily: style.fontFamily,
    },
    subtextStyle: { fontSize: style.fontSize, color: '#5C6773', fontFamily: style.fontFamily },
  }
}

function legendBlock(style: FigureStyle, extra?: Record<string, unknown>): EChartsOption['legend'] {
  return legendOption(style, extra) as EChartsOption['legend']
}

function numericColumn(sheet: Sheet, index: number): number[] {
  return sheet.rows.map((row) => parseNumber(row[index] ?? '') ?? 0)
}

function groupsFromLong(sheet: Sheet): { name: string; values: number[] }[] {
  const map = new Map<string, number[]>()
  sheet.rows.forEach((row) => {
    const name = (row[0] ?? '').trim()
    const value = parseNumber(row[1] ?? '')
    if (!name || value === null) return
    const list = map.get(name) ?? []
    list.push(value)
    map.set(name, list)
  })
  return [...map.entries()].map(([name, values]) => ({ name, values }))
}

function buildGroupedBar(sheet: Sheet, style: FigureStyle): EChartsOption {
  const categories = sheet.rows.map((row) => row[0] ?? '')
  const groups = groupedBarSeries(sheet)
  const seriesNames = groups.map((group) => group.name)
  const colors = colorsOf(style)
  const means = groups.map((group) => numericColumn(sheet, group.meanCol))
  const errors = groups.map((group) => numericColumn(sheet, group.errorCol))
  const scale = style.errorType === 'SE' ? 1 / Math.sqrt(3) : 1
  const opts = resolvedChartOptions(style)
  const horizontal = opts.barLayout === 'horizontal'
  const stacked = opts.barLayout === 'stacked' || opts.barLayout === 'percent'
  const count = Math.max(1, seriesNames.length)
  const totals = categories.map((_, index) => means.reduce((sum, column) => sum + (column[index] ?? 0), 0))
  const barValue = (seriesIndex: number, index: number) => {
    const raw = means[seriesIndex][index] ?? 0
    if (opts.barLayout !== 'percent') return raw
    const total = totals[index] || 1
    return (raw / total) * 100
  }

  const barSeries = seriesNames.map((name, seriesIndex) => ({
    id: name,
    name,
    type: 'bar' as const,
    data: categories.map((_, index) => barValue(seriesIndex, index)),
    barGap: stacked ? '0%' : '30%',
    barCategoryGap: '36%',
    stack: stacked ? 'groups' : undefined,
    itemStyle: { color: colors[seriesIndex % colors.length] },
    label: { show: opts.showValueLabels },
  }))

  const errorSeries = !opts.showErrorBars || stacked ? [] : seriesNames.map((name, seriesIndex) => {
    const errKey = `${name}误差`
    const errSpec = resolveSeriesChartStyle(style, style.seriesChartStyles?.[errKey] ? errKey : name, seriesIndex)
    const errPaint = linePaint(style, style.seriesChartStyles?.[errKey] ? errKey : name, seriesIndex)
    const errColor = style.seriesChartStyles?.[errKey]?.color || style.seriesChartStyles?.[name]?.color || '#1A1A1A'
    const errWidth = errPaint.hidden ? 0 : (style.seriesChartStyles?.[errKey]?.lineWidth ?? style.seriesChartStyles?.[name]?.lineWidth ?? 1)
    const errDash = echartsLineDash(errPaint.lineType)
    const errOpacity = errSpec.opacity ?? 1
    return {
    name: `${name}误差`,
    type: 'custom' as const,
    silent: true,
    renderItem: (params: { dataIndex: number }, api: {
      coord: (value: number[]) => number[]
      barLayout: (opt: { count: number; barGap: string; barCategoryGap: string }) => Array<{ offsetCenter: number }>
    }) => {
      const categoryIndex = params.dataIndex
      const value = means[seriesIndex][categoryIndex]
      const err = errors[seriesIndex][categoryIndex] * scale
      const layout = api.barLayout({ count, barGap: '30%', barCategoryGap: '36%', barWidth: `${Math.max(8, (style.barWidthPct ?? 54) / count)}%` } as never)
      const offset = layout[seriesIndex]?.offsetCenter ?? 0
      const half = 5
      const stroke = { stroke: errColor, lineWidth: errWidth, lineDash: errDash, opacity: errOpacity }
      const pair = errPaint.lineType === 'double' && errWidth > 0
      const strokeLine = (x1: number, y1: number, x2: number, y2: number) => {
        const lines = [{ type: 'line', shape: { x1, y1, x2, y2 }, style: stroke }]
        if (!pair) return lines
        const dx = x2 - x1
        const dy = y2 - y1
        const len = Math.hypot(dx, dy) || 1
        const ox = (-dy / len) * Math.max(1.4, errWidth)
        const oy = (dx / len) * Math.max(1.4, errWidth)
        lines.push({ type: 'line', shape: { x1: x1 + ox, y1: y1 + oy, x2: x2 + ox, y2: y2 + oy }, style: { ...stroke, lineWidth: Math.max(1, errWidth * 0.7) } })
        return lines
      }
      if (horizontal) {
        const center = api.coord([value, categoryIndex])
        const y = center[1] + offset
        const high = [api.coord([value + err, categoryIndex])[0], y]
        const low = [api.coord([value - err, categoryIndex])[0], y]
        return {
          type: 'group',
          children: [
            ...strokeLine(high[0], high[1], low[0], low[1]),
            ...strokeLine(high[0], high[1] - half, high[0], high[1] + half),
            ...strokeLine(low[0], low[1] - half, low[0], low[1] + half),
          ],
        }
      }
      const center = api.coord([categoryIndex, value])
      const x = center[0] + offset
      const high = [x, api.coord([categoryIndex, value + err])[1]]
      const low = [x, api.coord([categoryIndex, value - err])[1]]
      return {
        type: 'group',
        children: [
          ...strokeLine(high[0], high[1], low[0], low[1]),
          ...strokeLine(high[0] - half, high[1], high[0] + half, high[1]),
          ...strokeLine(low[0] - half, low[1], low[0] + half, low[1]),
        ],
      }
    },
    data: means[seriesIndex],
    z: 10,
  }
  })

  const starSeries = {
    id: '显著性',
    name: '显著性',
    type: 'scatter' as const,
    symbolSize: 1,
    itemStyle: { color: 'transparent' },
    label: {
      show: style.showSignificance !== false,
      formatter: (params: { dataIndex: number }) => style.significanceLabels?.[String(params.dataIndex)] ?? sheet.rows[params.dataIndex]?.[significanceColumn(sheet)] ?? '',
      color: '#1A1A1A',
      fontSize: style.fontSize,
      fontFamily: style.fontFamily,
      fontWeight: 700,
      offset: [0, -8],
    },
    data: categories.map((_, index) => {
      const top = Math.max(...means.map((column, seriesIndex) => (column[index] ?? 0) + (errors[seriesIndex][index] ?? 0) * scale))
      return horizontal ? [top + 1.6, index] : [index, top + 1.6]
    }),
  }

  const peak = Math.max(
    0,
    ...categories.map((_, index) => Math.max(...means.map((column, seriesIndex) => (column[index] ?? 0) + (errors[seriesIndex][index] ?? 0) * scale))),
  )
  const headroom = style.showSignificance !== false ? Math.max(peak * 0.08, 1.6) : Math.max(peak * 0.04, 0.6)
  const layout = cartesianLayout(style, { legendItems: seriesNames.length })
  return {
    backgroundColor: '#FFFFFF',
    title: titleBlock(style),
    tooltip: { trigger: 'axis' },
    legend: { ...legendBlock(style), data: seriesNames },
    grid: layout.grid,
    xAxis: horizontal ? {
      type: 'value',
      name: style.ylabel,
      nameLocation: 'middle',
      nameGap: layout.yNameGap,
      ...axisCommon(style),
      max: opts.barLayout === 'percent' ? 100 : niceAxisMax(peak + headroom),
    } : {
      type: 'category',
      data: categories,
      name: style.xlabel,
      nameLocation: 'middle',
      nameGap: layout.xNameGap,
      ...axisCommon(style),
      splitLine: { show: false },
    },
    yAxis: horizontal ? {
      type: 'category',
      data: categories,
      inverse: true,
      name: style.xlabel,
      nameLocation: 'middle',
      nameGap: layout.xNameGap,
      ...axisCommon(style),
      splitLine: { show: false },
    } : {
      type: 'value',
      name: style.ylabel,
      nameLocation: 'middle',
      nameGap: layout.yNameGap,
      ...axisCommon(style),
      max: opts.barLayout === 'percent' ? 100 : niceAxisMax(peak + headroom),
    },
    series: [...barSeries, ...errorSeries, starSeries],
  } as EChartsOption
}

function buildMultiLine(sheet: Sheet, style: FigureStyle): EChartsOption {
  const x = sheet.rows.map((row) => row[0] ?? '')
  const keys = lineSeriesKeys(sheet)
  const shown = new Set(visibleLineSeries(sheet, style))
  const dual = lineUsesDualAxis(style)
  const series: EChartsOption['series'] = []
  keys.forEach((name, index) => {
    if (!shown.has(name)) return
    const col = 1 + index * 3
    const line = resolveSeriesLineStyle(style, name, index)
    const color = seriesColor(style, name, index)
    const values = numericColumn(sheet, col)
    const lower = numericColumn(sheet, col + 1)
    const upper = numericColumn(sheet, col + 2)
    if (line.errorBand !== false) {
      series.push({
        name: '',
        type: 'line',
        data: lower,
        lineStyle: { opacity: 0 },
        stack: `ci-${name}`,
        symbol: 'none',
        silent: true,
        tooltip: { show: false },
        yAxisIndex: line.yAxisIndex ?? 0,
      })
      series.push({
        name: '',
        type: 'line',
        data: upper.map((value, i) => value - lower[i]),
        lineStyle: { opacity: 0 },
        stack: `ci-${name}`,
        symbol: 'none',
        areaStyle: { color, opacity: 0.16 },
        silent: true,
        tooltip: { show: false },
        yAxisIndex: line.yAxisIndex ?? 0,
      })
    }
    series.push({
      name,
      type: 'line',
      data: values,
      yAxisIndex: line.yAxisIndex ?? 0,
      symbol: 'circle',
      symbolSize: line.markerSize ?? style.symbolSize,
      lineStyle: { width: style.lineWidth, color },
      itemStyle: { color },
      label: {
        show: style.showLabels,
        fontSize: style.fontSize - 1,
        fontFamily: style.fontFamily,
        formatter: (params) => formatDataNumber(params.value,style),
      },
    })
  })
  const legendNames = keys.filter((name) => shown.has(name))
  const layout = cartesianLayout(style, { legendItems: legendNames.length, rightAxis: dual })
  const leftAxis = {
    type: 'value' as const,
    name: style.ylabel,
    nameLocation: 'middle' as const,
    nameGap: layout.yNameGap,
    ...axisCommon(style),
  }
  const rightName = keys[1] ? (style.seriesLabels?.[keys[1]] || keys[1]) : (style.y2label || '')
  return {
    backgroundColor: '#FFFFFF',
    title: titleBlock(style),
    tooltip: { trigger: 'axis' },
    legend: {
      ...legendBlock(style),
      data: legendNames,
    },
    animation: false,
    grid: layout.grid,
    xAxis: {
      type: 'category',
      data: x,
      name: style.xlabel,
      nameLocation: 'middle',
      nameGap: layout.xNameGap,
      boundaryGap: false,
      ...axisCommon(style),
    },
    yAxis: dual ? [leftAxis, {
      type: 'value',
      name: style.y2label || rightName,
      nameLocation: 'middle',
      nameGap: layout.yNameGap,
      ...axisCommon(style),
      splitLine: { show: false },
    }] : leftAxis,
    series,
  }
}

function buildDualAxis(sheet: Sheet, style: FigureStyle): EChartsOption {
  const colors = colorsOf(style)
  const layout = cartesianLayout(style, { legendItems: 2, rightAxis: true })
  return {
    backgroundColor: '#FFFFFF',
    title: titleBlock(style),
    tooltip: { trigger: 'axis' },
    legend: legendBlock(style),
    grid: layout.grid,
    xAxis: {
      type: 'category',
      data: sheet.rows.map((row) => row[0] ?? ''),
      name: style.xlabel,
      nameLocation: 'middle',
      nameGap: layout.xNameGap,
      ...axisCommon(style),
      splitLine: { show: false },
    },
    yAxis: [
      {
        type: 'value',
        name: style.ylabel || sheet.columns[1],
        nameLocation: 'middle',
        nameGap: layout.yNameGap,
        ...axisCommon(style),
      },
      {
        type: 'value',
        name: style.y2label || sheet.columns[2],
        nameLocation: 'middle',
        nameGap: layout.yNameGap,
        ...axisCommon(style),
        splitLine: { show: false },
      },
    ],
    series: [
      {
        name: sheet.columns[1],
        type: 'line',
        data: numericColumn(sheet, 1),
        yAxisIndex: 0,
        symbol: 'circle',
        lineStyle: { width: style.lineWidth, color: colors[0] },
        itemStyle: { color: colors[0] },
        areaStyle: { color: colors[0], opacity: 0.08 },
      },
      {
        name: sheet.columns[2],
        type: 'line',
        data: numericColumn(sheet, 2),
        yAxisIndex: 1,
        symbol: 'diamond',
        lineStyle: { width: style.lineWidth, color: colors[1], type: 'dashed' },
        itemStyle: { color: colors[1] },
      },
    ],
  }
}

function buildBox(sheet: Sheet, style: FigureStyle): EChartsOption {
  const groups = groupsFromLong(sheet)
  const colors = colorsOf(style)
  const boxData = groups.map((group) => {
    const stats = boxStats(group.values)
    return [stats.min, stats.q1, stats.median, stats.q3, stats.max]
  })
  const opts = resolvedChartOptions(style)
  const scatter = opts.showPoints ? groups.flatMap((group, index) =>
    group.values.map((value, point) => [index + ((point % 5) - 2) * 0.04, value]),
  ) : []
  const means = opts.showMean ? groups.map((group, index) => [index, mean(group.values)]) : []
  const layout = cartesianLayout(style, { legendItems: 3 })
  return {
    backgroundColor: '#FFFFFF',
    title: titleBlock(style),
    tooltip: { trigger: 'item' },
    legend: legendBlock(style),
    grid: layout.grid,
    xAxis: {
      type: 'category',
      data: groups.map((group) => group.name),
      name: style.xlabel,
      nameLocation: 'middle',
      nameGap: layout.xNameGap,
      ...axisCommon(style),
      splitLine: { show: false },
    },
    yAxis: {
      type: 'value',
      name: style.ylabel,
      nameLocation: 'middle',
      nameGap: layout.yNameGap,
      scale: true,
      ...axisCommon(style),
    },
    series: [
      {
        name: '箱线',
        type: 'boxplot',
        data: boxData,
        itemStyle: { color: colors[1], borderColor: colors[3], borderWidth: opts.notch ? 1.8 : 1.2 },
      },
      {
        name: '观测点',
        type: 'scatter',
        data: scatter,
        symbolSize: 7,
        itemStyle: { color: colors[0], opacity: 0.75 },
      },
      {
        name: '均值',
        type: 'scatter',
        data: means,
        symbol: 'diamond',
        symbolSize: 10,
        itemStyle: { color: colors[2] },
        label: { show: false },
      },
    ],
  }
}

function buildKde(sheet: Sheet, style: FigureStyle): EChartsOption {
  const groups = groupsFromLong(sheet)
  const colors = colorsOf(style)
  const all = groups.flatMap((group) => group.values)
  const min = Math.min(...all)
  const max = Math.max(...all)
  const pad = (max - min) * 0.15 || 1
  const grid = Array.from({ length: 80 }, (_, index) => min - pad + ((max - min + pad * 2) * index) / 79)
  const opts = resolvedChartOptions(style)
  const bins = opts.histBins
  const width = (max - min) / bins || 1
  const series: EChartsOption['series'] = []
  groups.forEach((group, index) => {
    const counts = Array<number>(bins).fill(0)
    group.values.forEach((value) => {
      const bin = Math.min(bins - 1, Math.max(0, Math.floor((value - min) / width)))
      counts[bin] += 1
    })
    const density = counts.map((count) => count / (group.values.length * width))
    const centers = density.map((_, bin) => min + width * (bin + 0.5))
    if (opts.histMode === 'step') {
      const steps = centers.flatMap((center, bin) => [[center - width / 2, density[bin]], [center + width / 2, density[bin]]])
      series.push({
        name: `${group.name} 直方图`,
        type: 'line',
        data: steps,
        showSymbol: false,
        step: 'middle',
        areaStyle: { color: colors[index % colors.length], opacity: 0.18 },
        lineStyle: { width: style.lineWidth, color: colors[index % colors.length] },
      })
    } else {
      series.push({
        name: `${group.name} 直方图`,
        type: 'bar',
        data: centers.map((center, bin) => [center, density[bin]]),
        barWidth: '70%',
        itemStyle: { color: colors[index % colors.length], opacity: 0.28 },
      })
    }
    if (opts.histDensity) {
      series.push({
        name: `${group.name} 核密度`,
        type: 'line',
        data: grid.map((x, point) => [x, gaussianKde(group.values, grid)[point]]),
        showSymbol: false,
        smooth: true,
        lineStyle: { width: style.lineWidth, color: colors[index % colors.length] },
      })
    }
  })
  const layout = cartesianLayout(style, { legendItems: groups.length * 2 })
  return {
    backgroundColor: '#FFFFFF',
    title: titleBlock(style),
    tooltip: { trigger: 'axis' },
    legend: legendBlock(style),
    grid: layout.grid,
    xAxis: {
      type: 'value',
      name: style.xlabel,
      nameLocation: 'middle',
      nameGap: layout.xNameGap,
      ...axisCommon(style),
    },
    yAxis: {
      type: 'value',
      name: style.ylabel,
      nameLocation: 'middle',
      nameGap: layout.yNameGap,
      ...axisCommon(style),
    },
    series,
  }
}

export function correlationFromSheet(sheet: Sheet): { labels: string[]; matrix: number[][] } {
  const labels = sheet.columns.slice(1)
  if (sheet.rows.length === labels.length && labels.length >= 2) {
    const matrix = sheet.rows.map((row) => labels.map((_, index) => parseNumber(row[index + 1] ?? '') ?? 0))
    return { labels, matrix }
  }
  const columns = labels.map((_, index) => numericColumn(sheet, index + 1))
  const matrix = labels.map((_, i) => labels.map((__, j) => (i === j ? 1 : pearson(columns[i], columns[j]))))
  return { labels, matrix }
}

function buildCorr(sheet: Sheet, style: FigureStyle): EChartsOption {
  const { labels, matrix } = correlationFromSheet(sheet)
  const data = labels.flatMap((_, y) =>
    labels.map((__, x) => {
      const value = matrix[y][x]
      const strong = style.highlightCollinear && x !== y && Math.abs(value) >= 0.75
      return {
        value: [x, y, value],
        itemStyle: strong ? { borderColor: '#1A1A1A', borderWidth: 1.6 } : undefined,
        label: {
          color: Math.abs(value) > 0.55 ? '#FFFFFF' : '#1A1A1A',
          fontSize: style.fontSize,
          fontFamily: style.fontFamily,
          formatter: formatDataNumber(value,style),
        },
      }
    }),
  )
  const colors = style.continuousColormap === 'PuOr' ? DIVERGING.PuOr : DIVERGING.RdBu
  const layout = cartesianLayout(style, {
    legendItems: 0,
    xName: Boolean(style.xlabel),
    extraRight: 48,
    extraLeft: 8,
    extraBottom: 6,
  })
  return {
    backgroundColor: '#FFFFFF',
    title: titleBlock(style),
    tooltip: { formatter: (params) => {
      const value = (params as { value: number[] }).value
      return `${labels[value[1]]} × ${labels[value[0]]}<br/>r = ${formatDataNumber(value[2],style)}`
    } },
    grid: layout.grid,
    xAxis: {
      type: 'category',
      data: labels,
      name: style.xlabel,
      nameLocation: 'middle',
      nameGap: layout.xNameGap,
      ...axisCommon(style),
      splitArea: { show: true },
    },
    yAxis: {
      type: 'category',
      data: labels,
      inverse: true,
      ...axisCommon(style),
      splitArea: { show: true },
    },
    visualMap: {
      min: -1,
      max: 1,
      calculable: true,
      orient: 'vertical',
      right: 8,
      top: 'middle',
      inRange: { color: colors },
      textStyle: { fontSize: style.fontSize - 1, fontFamily: style.fontFamily },
    },
    series: [
      {
        type: 'heatmap',
        data,
        label: { show: resolvedChartOptions(style).heatLabels, fontSize: style.fontSize, fontFamily: style.fontFamily },
        itemStyle: (() => {
          const grid = style.seriesChartStyles?.['网格描边']
          const paint = linePaint(style, '网格描边', 0)
          if (!resolvedChartOptions(style).heatBorder && !grid) return undefined
          return { borderColor: grid?.color || '#1A1A1A', borderWidth: paint.hidden ? 0 : (grid?.lineWidth ?? 1), opacity: grid?.opacity }
        })(),
      },
    ],
  }
}

function regressionAnnotation(
  x: number[],
  y: number[],
  r2: number,
  style: FigureStyle,
  grid: { left: number; right: number; top: number; bottom: number },
) {
  const xMin = Math.min(...x)
  const xMax = Math.max(...x)
  const yMin = Math.min(...y)
  const yMax = Math.max(...y)
  const xSpan = xMax - xMin || 1
  const ySpan = yMax - yMin || 1
  const corners = [
    { id: 'ul', nx: 0.1, ny: 0.9 },
    { id: 'ur', nx: 0.9, ny: 0.9 },
    { id: 'll', nx: 0.1, ny: 0.12 },
    { id: 'lr', nx: 0.9, ny: 0.12 },
  ] as const
  let best: (typeof corners)[number] = corners[0]
  let bestScore = -1
  for (const corner of corners) {
    let nearest = Infinity
    for (let index = 0; index < x.length; index += 1) {
      const nx = (x[index] - xMin) / xSpan
      const ny = (y[index] - yMin) / ySpan
      const labelNy = Math.min(1.05, ny + 0.1)
      nearest = Math.min(nearest, Math.hypot(nx - corner.nx, ny - corner.ny), Math.hypot(nx - corner.nx, labelNy - corner.ny))
    }
    if (nearest > bestScore) {
      bestScore = nearest
      best = corner
    }
  }
  const inset = 12
  const place =
    best.id === 'ul'
      ? { left: grid.left + inset, top: grid.top + inset }
      : best.id === 'ur'
        ? { right: grid.right + inset, top: grid.top + inset }
        : best.id === 'll'
          ? { left: grid.left + inset, bottom: grid.bottom + inset }
          : { right: grid.right + inset, bottom: grid.bottom + inset }
  return {
    type: 'text',
    ...place,
    style: {
      text: `R² = ${formatDataNumber(r2,style)}`,
      fill: '#0F172A',
      font: `650 ${style.fontSize + 1}px ${style.fontFamily}`,
      backgroundColor: 'rgba(255,255,255,0.9)',
      padding: [3, 6],
      borderRadius: 3,
    },
  }
}

function buildBubble(sheet: Sheet, style: FigureStyle): EChartsOption {
  const x = numericColumn(sheet, 1)
  const y = numericColumn(sheet, 2)
  const size = numericColumn(sheet, 3)
  const fit = linearRegression(x, y)
  const xMin = Math.min(...x)
  const xMax = Math.max(...x)
  const colors = colorsOf(style)
  const maxSize = Math.max(...size, 1)
  const layout = cartesianLayout(
    { ...style, xlabel: style.xlabel || sheet.columns[1] },
    { legendItems: 2, extraTop: 8 },
  )
  return {
    backgroundColor: '#FFFFFF',
    title: titleBlock(style),
    tooltip: {
      formatter: (params) => {
        const value = (params as { value: number[]; name?: string }).value
        return `${(params as { name?: string }).name ?? ''}<br/>x=${value[0]}<br/>y=${value[1]}`
      },
    },
    legend: legendBlock(style),
    grid: layout.grid,
    xAxis: {
      type: 'value',
      name: style.xlabel || sheet.columns[1],
      nameLocation: 'middle',
      nameGap: layout.xNameGap,
      scale: true,
      ...axisCommon(style),
    },
    yAxis: {
      type: 'value',
      name: style.ylabel || sheet.columns[2],
      nameLocation: 'middle',
      nameGap: layout.yNameGap,
      scale: true,
      ...axisCommon(style),
    },
    series: [
      {
        name: '样本',
        type: 'scatter',
        data: sheet.rows.map((row, index) => ({
          name: row[0],
          value: [x[index], y[index], size[index]],
        })),
        symbolSize: (value: number[]) => 10 + (value[2] / maxSize) * 22,
        itemStyle: { color: colors[0], opacity: 0.78 },
        label: {
          show: style.showLabels,
          formatter: '{b}',
          position: 'top',
          fontSize: style.fontSize - 1,
          fontFamily: style.fontFamily,
        },
      },
      {
        name: `拟合 R²=${formatDataNumber(fit.r2,style)}`,
        type: 'line',
        data: [
          [xMin, fit.intercept + fit.slope * xMin],
          [xMax, fit.intercept + fit.slope * xMax],
        ],
        showSymbol: false,
        lineStyle: { color: colors[3] ?? '#3C5488', width: style.lineWidth },
      },
    ],
    graphic: [regressionAnnotation(x, y, fit.r2, style, layout.grid)],
  }
}

function buildRadar(sheet: Sheet, style: FigureStyle): EChartsOption {
  const colors = colorsOf(style)
  const slot = legendSlot(style)
  const indicators = sheet.rows.map((row) => {
    const values = sheet.columns.slice(1).map((_, index) => parseNumber(row[index + 1] ?? '') ?? 0)
    return { name: row[0] ?? '', max: Math.max(1, ...values) * 1.05 }
  })
  const centerY = slot === 'top' ? '60%' : slot === 'bottom' ? '52%' : '56%'
  const centerX = slot === 'right' ? '44%' : '50%'
  const radius = slot === 'none' ? '64%' : slot === 'right' ? '54%' : '56%'
  return {
    backgroundColor: '#FFFFFF',
    title: titleBlock(style),
    tooltip: {},
    legend: legendBlock(style),
    radar: {
      indicator: indicators,
      center: [centerX, centerY],
      radius,
      axisName: { color: '#1A1A1A', fontSize: style.fontSize, fontFamily: style.fontFamily },
      splitLine: { lineStyle: { color: '#D0D0D0' } },
      splitArea: { areaStyle: { color: ['#FFFFFF', '#F7F5F0'] } },
    },
    series: [
      {
        type: 'radar',
        data: sheet.columns.slice(1).map((name, index) => ({
          name,
          value: sheet.rows.map((row) => parseNumber(row[index + 1] ?? '') ?? 0),
          symbol: resolvedChartOptions(style).radarMarkers ? 'circle' : 'none',
          symbolSize: style.symbolSize,
          lineStyle: { width: style.lineWidth, color: colors[index % colors.length] },
          itemStyle: { color: colors[index % colors.length] },
          areaStyle: resolvedChartOptions(style).radarFill ? { color: colors[index % colors.length], opacity: 0.12 } : undefined,
        })),
      },
    ],
  }
}

function buildSankey(sheet: Sheet, style: FigureStyle): EChartsOption {
  const colors = colorsOf(style)
  const nodes = new Set<string>()
  const links = sheet.rows
    .map((row) => {
      const source = (row[0] ?? '').trim()
      const target = (row[1] ?? '').trim()
      const value = parseNumber(row[2] ?? '') ?? 0
      if (!source || !target) return null
      nodes.add(source)
      nodes.add(target)
      return { source, target, value }
    })
    .filter((item): item is { source: string; target: string; value: number } => item !== null)
  return {
    backgroundColor: '#FFFFFF',
    title: titleBlock(style),
    tooltip: { trigger: 'item' },
    series: [
      {
        type: 'sankey',
        top: titleBand(style) + 8,
        bottom: 28,
        left: 24,
        right: 96,
        data: [...nodes].map((name, index) => ({
          name,
          itemStyle: { color: colors[index % colors.length] },
        })),
        links,
        label: { fontSize: style.fontSize, fontFamily: style.fontFamily, color: '#1A1A1A' },
        lineStyle: { color: 'gradient', opacity: 0.35 },
        emphasis: { focus: 'adjacency' },
      },
    ],
  }
}

// Combination templates use the existing Cartesian layout and presentation pipeline.
function buildCombination(id: TemplateId, sheet: Sheet, style: FigureStyle): EChartsOption {
  const colors = colorsOf(style)
  const dual = id === 'bar-line-dual' || id === 'pareto'
  const numericX = id === 'observed-model' || id === 'stacked-area' || id === 'parity-plot'
  const palette = (i: number) => colors[i % colors.length]
  const value = (row: string[], col: number) => parseNumber(row[col] ?? '')
  const nonnegative = (row: string[], col: number) => {
    const v = value(row, col)
    return v !== null && v >= 0 ? v : null
  }
  const names = sheet.columns.slice(1)
  const series: Record<string, unknown>[] = []
  const line = (name: string, data: unknown[], index: number, extra: object = {}) => ({
    name, type: 'line', data, symbol: 'circle', connectNulls: false,
    lineStyle: { color: palette(index), width: style.lineWidth },
    itemStyle: { color: palette(index) }, ...extra,
  })
  const bar = (name: string, data: unknown[], index: number, extra: object = {}) => ({
    name, type: 'bar', data, itemStyle: { color: palette(index) }, ...extra,
  })
  const rows = numericX ? sheet.rows.filter(r => value(r, 0) !== null).slice().sort((a,b) => value(a,0)! - value(b,0)!) : sheet.rows
  let categories = rows.map(r => r[0] ?? '')
  let bounds: { min?: number; max?: number } = {}
  const add = (s: Record<string, unknown>) => series.push(s)
  if (id === 'bar-line-dual') {
    if (names[0]) add(bar(names[0], rows.map(r => value(r, 1)), 0))
    if (names[1]) add(line(names[1], rows.map(r => value(r, 2)), 1, { yAxisIndex: 1 }))
  } else if (id === 'stacked-bar-total' || id === 'stacked-area') {
    names.forEach((name, i) => {
      const data = rows.map(r => {
        const v = nonnegative(r, i+1)
        return numericX ? [value(r,0),v] : v
      })
      if (id === 'stacked-area') {
        const opts = resolvedChartOptions(style)
        const values = rows.map((row) => nonnegative(row, i + 1))
        const totals = rows.map((row) => names.reduce((sum, _, col) => sum + (nonnegative(row, col + 1) ?? 0), 0))
        const plotted = rows.map((row, rowIndex) => {
          const raw = values[rowIndex]
          const value = opts.areaMode === 'percent' && raw != null ? (totals[rowIndex] ? (raw / totals[rowIndex]) * 100 : 0) : raw
          return numericX ? [parseNumber(row[0] ?? '') , value] : value
        })
        add(line(name, plotted, i, {
          stack: opts.areaMode === 'overlay' ? undefined : 'components',
          showSymbol: false,
          areaStyle: { opacity: opts.areaOpacity },
          lineStyle: { color: palette(i), width: opts.areaLine ? style.lineWidth : 0 },
        }))
      }
      else add(bar(name, data, i, { stack: resolvedChartOptions(style).barLayout === 'grouped' ? undefined : 'components' }))
    })
    if (id === 'stacked-bar-total') {
      const totals = rows.map(r => {
        const v = names.map((_, i) => nonnegative(r, i+1))
        return v.length && v.every(x => x !== null) ? v.reduce<number>((sum,x) => sum + (x ?? 0), 0) : null
      })
      add(line('完整合计', totals, names.length, { z: 5 }))
    }
  } else if (id === 'observed-model') {
    if (names[0]) add({ name: names[0], type: 'scatter', data: rows.filter(r => value(r,1) !== null).map(r => [value(r,0),value(r,1)]), itemStyle: { color: palette(0) }, z: 5 })
    if (names[1]) add(line(names[1], rows.map(r => [value(r,0),value(r,2)]), 1, { showSymbol: false }))
  } else if (id === 'parity-plot') {
    const points = rows.filter(r => value(r,1) !== null).map(r => [value(r,0)!,value(r,1)!])
    let low = Infinity, high = -Infinity
    points.forEach(p => p.forEach(v => { low = Math.min(low,v); high = Math.max(high,v) }))
    if (!points.length) { low = 0; high = 1 }
    const pad = (high-low)*0.05 || Math.max(Math.abs(low)*0.05,0.05)
    bounds = { min: low-pad, max: high+pad }
    add({ name: names[0] || '预测值', type: 'scatter', data: points, itemStyle: { color: palette(0) }, z: 5 })
    add(line('1:1 参考线', [[bounds.min,bounds.min],[bounds.max,bounds.max]], 1, { showSymbol: false, lineStyle: { color: '#626A73', type: 'dashed', width: style.lineWidth } }))
  } else if (id === 'pareto') {
    const ranked = rows.flatMap(r => { const v = nonnegative(r,1); return v === null ? [] : [{ name: r[0] ?? '', value: v }] }).sort((a,b) => b.value-a.value)
    categories = ranked.map(r => r.name)
    const total = ranked.reduce((sum,r) => sum+r.value,0)
    let sum = 0
    add(bar(names[0] || '贡献量', ranked.map(r => r.value), 0))
    add(line('累计贡献 (%)', ranked.map(r => { sum += r.value; return total > 0 ? 100*sum/total : null }), 1, {
      yAxisIndex: 1, markLine: { silent: true, symbol: 'none', lineStyle: { type: 'dashed' }, data: [{ yAxis: 80, name: '80%' }] },
    }))
  }
  const legendNames = series.map(s => String(s.name ?? ''))
  const layout = cartesianLayout(style, { legendItems: legendNames.length, rightAxis: dual })
  const xAxis = {
    ...axisCommon(style), type: numericX ? 'value' : 'category', ...(numericX ? {} : { data: categories }),
    name: style.xlabel || sheet.columns[0], nameLocation: 'middle', nameGap: layout.xNameGap,
    splitLine: { show: false }, ...bounds,
  }
  const yAxis = {
    ...axisCommon(style), type: 'value', name: style.ylabel, nameLocation: 'middle', nameGap: layout.yNameGap, ...bounds,
  }
  const y2 = {
    ...axisCommon(style), type: 'value', position: 'right', name: style.y2label || names[1],
    nameLocation: 'middle', nameGap: layout.yNameGap, splitLine: { show: false },
    ...(id === 'pareto' ? { min: 0, max: 100 } : {}),
  }
  // ECharts keeps parity axes numerically equal; physical aspect ratio is not locked.
  return { backgroundColor: '#FFFFFF', title: titleBlock(style), tooltip: { trigger: id === 'parity-plot' ? 'item' : 'axis' },
    legend: legendBlock(style, { data: legendNames }), grid: layout.grid, xAxis, yAxis: dual ? [yAxis, y2] : yAxis, series } as unknown as EChartsOption
}

export function buildOption(
  templateId: TemplateId,
  sheet: Sheet,
  style: FigureStyle,
): EChartsOption {
  if (isAdvancedChart(templateId)) return advancedOption(templateId, sheet, style)
  switch (templateId) {
    case 'bar-line-dual':
    case 'stacked-bar-total':
    case 'stacked-area':
    case 'observed-model':
    case 'parity-plot':
    case 'pareto':
      return buildCombination(templateId, sheet, style)
    case 'grouped-bar-error':
      return buildGroupedBar(sheet, style)
    case 'multi-line-ci':
      return buildMultiLine(sheet, style)
    case 'dual-axis':
      return buildDualAxis(sheet, style)
    case 'box-scatter':
      return buildBox(sheet, style)
    case 'kde-hist':
      return buildKde(sheet, style)
    case 'corr-heatmap':
      return buildCorr(sheet, style)
    case 'bubble-regression':
      return buildBubble(sheet, style)
    case 'radar':
      return buildRadar(sheet, style)
    case 'sankey':
      return buildSankey(sheet, style)
    default:
      return { title: titleBlock(style) }
  }
}

export function buildSurfacePayload(sheet: Sheet, style: FigureStyle, combined = false) {
  const x = sheet.columns.slice(1).map((name) => combined ? (parseNumber(name) ?? NaN) : Number(String(name).replace(/[^\d.]/g, '')) || 0)
  const y = sheet.rows.map((row) => parseNumber(row[0] ?? '') ?? (combined ? NaN : 0))
  const z = sheet.rows.map((row) => sheet.columns.slice(1).map((_, index) => parseNumber(row[index + 1] ?? '') ?? (combined ? null : 0)))
  const colorscale = plotlyColorscale(style.continuousColormap)
  return formatPlotlyNumbers({
    data: [
      {
        type: 'surface',
        x,
        y,
        z,
        colorscale,
        colorbar: scientificColorbar(style),
        contours: { z: { show: resolvedChartOptions(style).contourLines && !linePaint(style, '等高线', 0).hidden, usecolormap: !style.seriesChartStyles?.['等高线']?.color, color: resolveSeriesChartStyle(style, '等高线', 0).color, width: (linePaint(style, '等高线', 0).width || 1) * (linePaint(style, '等高线', 0).lineType === 'double' ? 1.8 : 1), project: { z: resolvedChartOptions(style).contourLines } } },
      },
      ...(combined ? [{ type: 'contour', name: '等高线', x, y, z, colorscale, showscale: false, contours: { coloring: 'heatmap', showlabels: resolvedChartOptions(style).contourLabels, showlines: resolvedChartOptions(style).contourLines && !linePaint(style, '等高线', 0).hidden }, line: { color: resolveSeriesChartStyle(style, '等高线', 0).color, width: (linePaint(style, '等高线', 0).width || 1) * (linePaint(style, '等高线', 0).lineType === 'double' ? 1.8 : 1), dash: plotlyDash(linePaint(style, '等高线', 0).lineType) }, opacity: resolveSeriesChartStyle(style, '等高线', 0).opacity, connectgaps: false }] : []),
    ],
    layout: {
      ...scientificLayout(style,!combined,true,false),
      ...(combined ? { xaxis: { domain: [0.55, 1], title: { text: style.xlabel } }, yaxis: { domain: [0.02, 0.98], title: { text: style.ylabel } } } : {}),
      scene: {
        ...(combined ? { domain: { x: [0, 0.48], y: [0, 1] } } : {}),
        xaxis: {
          title: { text: style.xlabel || 'X', font: { family: style.fontFamily, size: style.fontSize + 1 } },
          tickfont: { family: style.fontFamily, size: style.fontSize },
          backgroundcolor: '#FFFFFF',
          gridcolor: '#E5E5E5',
        },
        yaxis: {
          title: { text: style.ylabel || '时间 (min)', font: { family: style.fontFamily, size: style.fontSize + 1 } },
          tickfont: { family: style.fontFamily, size: style.fontSize },
          backgroundcolor: '#FFFFFF',
          gridcolor: '#E5E5E5',
        },
        zaxis: {
          title: { text: style.y2label || '驱替效率 (%)', font: { family: style.fontFamily, size: style.fontSize + 1 } },
          tickfont: { family: style.fontFamily, size: style.fontSize },
          backgroundcolor: '#FFFFFF',
          gridcolor: '#E5E5E5',
        },
        ...scientificSceneGeometry(combined?'surface-contour':'surface-3d'),
      },
      font: { family: style.fontFamily, size: style.fontSize },
    },
  },style)
}
