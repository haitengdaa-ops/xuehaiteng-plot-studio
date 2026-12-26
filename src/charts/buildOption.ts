import type { EChartsOption } from 'echarts'
import {
  HEATMAP_ROW_ORDER,
  HEATMAP_STAGE_ORDER,
  MC_MODE_ORDER,
  WEIGHT_STAGE_ORDER,
} from '../data/paper'
import { alignedWeights, type EvaluationResult } from '../engine/evaluate'
import {
  boxStats,
  gaussianKde,
  linearRegression,
  mean,
  parseNumber,
  pearson,
} from '../engine/stats'
import { DIVERGING, paletteById } from '../theme/palettes'
import type { FigureStyle, PaperStage, Sheet, TemplateId } from '../types'
import { cartesianLayout, legendBand, legendOption, legendSlot, titleBand } from './layout'

const PAPER_WEIGHT_COLORS: Record<string, string> = {
  CCP: '#1F4E79',
  TSC: '#2E8B57',
  CNI: '#E69F00',
  ICP: '#D55E00',
  INP: '#7570B3',
}

const PAPER_MODE_COLORS: Record<string, string> = {
  'LD-100': '#08519C',
  CF: '#31A354',
  CP: '#E6550D',
  'LD-120': '#756BB1',
  'Sin-120': '#17BECF',
  'LD-80': '#FD8D3C',
  'Sin-80': '#BDBDBD',
  'Sin-100': '#969696',
}

const YLGNBU = ['#FFFFD9', '#C7E9B4', '#7FCDBB', '#41B6C4', '#1D91C0', '#225EA8', '#0C2C84']
const VIRIDIS = ['#440154', '#3B528B', '#21918C', '#5EC962', '#FDE725']

function colorsOf(style: FigureStyle): string[] {
  return paletteById(style.paletteId).colors
}

function axisCommon(style: FigureStyle) {
  return {
    axisLine: { lineStyle: { color: '#2B2B2B', width: 0.9 } },
    axisTick: {
      show: true,
      inside: style.tickDirection === 'in',
      lineStyle: { color: '#2B2B2B' },
    },
    axisLabel: { color: '#1A1A1A', fontSize: style.fontSize, fontFamily: style.fontFamily },
    nameTextStyle: { color: '#1A1A1A', fontSize: style.fontSize + 0.5, fontFamily: style.fontFamily },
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

export function buildPaperHeatmapOption(
  evaluation: EvaluationResult,
  stages: PaperStage[],
  style: FigureStyle,
): EChartsOption {
  const stageMap = new Map(evaluation.stages.map((stage) => [stage.id, stage]))
  const gradeMap = new Map(evaluation.stages.map((stage, index) => [stage.id, evaluation.grades[index]]))
  const heatData: Array<{
    value: [number, number, number]
    label: { color: string; fontWeight: number; fontSize: number; lineHeight: number; formatter: string }
  }> = []

  HEATMAP_ROW_ORDER.forEach((mode, rowIndex) => {
    HEATMAP_STAGE_ORDER.forEach((stageId, colIndex) => {
      const stage = stageMap.get(stageId)
      if (!stage) return
      const modeIndex = stage.modes.indexOf(mode)
      const value = stage.e[modeIndex] ?? 0
      const grade = gradeMap.get(stageId)?.[modeIndex] ?? ''
      const isMax = value === Math.max(...stage.e)
      heatData.push({
        value: [colIndex, rowIndex, value],
        label: {
          color: value >= 0.44 ? '#FFFFFF' : '#1A1A1A',
          fontWeight: isMax ? 700 : 500,
          fontSize: 11,
          lineHeight: 14,
          formatter: `${value.toFixed(3)}\n(${grade})`,
        },
      })
    })
  })

  const concIds = ['S1', 'S2', 'S3', 'S4'] as const
  const xLabels = concIds.map((id) => stages.find((stage) => stage.id === id)?.shortLabel.replace('\n', ' ') ?? id)
  const means = evaluation.stageMeans
  const maxs = evaluation.stageMax
  const slot = legendSlot(style)
  const legendItems = 2
  const band = legendBand(style, legendItems, slot)
  const headerShift = slot === 'top' ? band + 10 : 0
  const gridTop = 104 + headerShift
  const gridBottom = 62 + (slot === 'bottom' ? band + 16 : 8)
  const panelRight = slot === 'right' ? 118 : 36

  return {
    backgroundColor: '#FFFFFF',
    animation: false,
    title: [
      {
        text: style.title || '跨阶段统一综合指数 E 与 Fisher-Jenks 分级',
        left: 'center',
        top: 4,
        textStyle: { fontSize: style.titleSize, fontWeight: 650, fontFamily: style.fontFamily, color: '#1A1A1A' },
      },
      {
        text: '(a) 综合指数 E 及分级',
        left: '22%',
        top: 46 + headerShift,
        textAlign: 'center',
        textStyle: { fontSize: style.fontSize + 1, fontWeight: 650, fontFamily: style.fontFamily },
      },
      {
        text: '(b) 阶段均值衰减与最优停注窗口',
        left: slot === 'right' ? '70%' : '74%',
        top: 46 + headerShift,
        textAlign: 'center',
        textStyle: { fontSize: style.fontSize + 1, fontWeight: 650, fontFamily: style.fontFamily },
      },
    ],
    tooltip: { trigger: 'item' },
    grid: [
      { left: 72, width: '40%', top: gridTop, bottom: gridBottom },
      { left: '58%', right: panelRight, top: gridTop, bottom: gridBottom },
    ],
    xAxis: [
      {
        type: 'category',
        data: HEATMAP_STAGE_ORDER.map((id) => stages.find((stage) => stage.id === id)?.shortLabel.replace('\n', ' ') ?? id),
        gridIndex: 0,
        axisTick: { show: false },
        axisLabel: { fontSize: style.fontSize, fontFamily: style.fontFamily, interval: 0 },
        splitArea: { show: false },
      },
      {
        type: 'category',
        data: xLabels,
        gridIndex: 1,
        boundaryGap: false,
        ...axisCommon(style),
        splitLine: { show: false },
      },
    ],
    yAxis: [
      {
        type: 'category',
        data: HEATMAP_ROW_ORDER,
        gridIndex: 0,
        inverse: true,
        axisTick: { show: false },
        axisLabel: { fontSize: style.fontSize, fontFamily: style.fontFamily, fontWeight: 650 },
      },
      {
        type: 'value',
        gridIndex: 1,
        min: 0,
        max: 0.84,
        name: style.ylabel || '综合评价指数 E',
        nameLocation: 'middle',
        nameGap: 36,
        ...axisCommon(style),
      },
    ],
    visualMap: {
      min: 0,
      max: 0.75,
      calculable: false,
      orient: 'vertical',
      left: '49.2%',
      top: 'middle',
      itemWidth: 12,
      itemHeight: 148,
      text: ['高', '低'],
      inRange: { color: style.continuousColormap === 'Viridis' ? VIRIDIS : YLGNBU },
      textStyle: { fontSize: style.fontSize - 1, fontFamily: style.fontFamily },
    },
    series: [
      {
        type: 'heatmap',
        xAxisIndex: 0,
        yAxisIndex: 0,
        data: heatData,
        label: {
          show: style.showLabels,
          fontSize: 11,
          fontFamily: style.fontFamily,
          lineHeight: 14,
        },
        itemStyle: { borderColor: '#FFFFFF', borderWidth: 1 },
        emphasis: { itemStyle: { shadowBlur: 0 } },
      },
      {
        type: 'scatter',
        xAxisIndex: 0,
        yAxisIndex: 0,
        data: [],
        markLine: {
          symbol: 'none',
          silent: true,
          label: { show: false },
          data: [
            { xAxis: 1.5, lineStyle: { color: '#D95F02', type: 'dashed', width: 1.6 } },
            { xAxis: 3.5, lineStyle: { color: '#4D4D4D', type: 'solid', width: 1.4 } },
          ],
        },
      },
      {
        name: '阶段最优模式 Emax',
        type: 'line',
        xAxisIndex: 1,
        yAxisIndex: 1,
        data: maxs,
        symbol: 'rect',
        symbolSize: 7,
        lineStyle: { color: '#2B8CBE', width: style.lineWidth, type: 'dashed' },
        itemStyle: { color: '#2B8CBE' },
        label: {
          show: style.showLabels,
          position: 'top',
          color: '#2B8CBE',
          fontSize: style.fontSize - 1,
          formatter: (params) => Number(params.value).toFixed(3),
        },
        markArea: {
          silent: true,
          itemStyle: { color: 'rgba(253, 224, 194, 0.55)' },
          data: [[{ xAxis: xLabels[1] }, { xAxis: xLabels[2] }]],
        },
        markLine: {
          symbol: 'none',
          silent: true,
          data: [
            {
              yAxis: evaluation.tProfitHigh,
              lineStyle: { color: '#1B7837', type: 'dotted', width: 1.15 },
              label: {
                formatter: `Ⅰ/Ⅱ级 (${evaluation.tProfitHigh.toFixed(4)})`,
                color: '#1B7837',
                fontSize: 10,
                position: slot === 'right' ? 'insideStartTop' : 'insideEndTop',
              },
            },
            {
              yAxis: evaluation.tProfitLow,
              lineStyle: { color: '#D95F02', type: 'dashed', width: 1.1 },
              label: {
                formatter: `Ⅱ/Ⅲ级 (${evaluation.tProfitLow.toFixed(4)})`,
                color: '#D95F02',
                fontSize: 10,
                position: 'insideStartTop',
              },
            },
            {
              yAxis: evaluation.tLoss,
              lineStyle: { color: '#B2182B', type: 'dashed', width: 1.1 },
              label: {
                formatter: `Ⅳ/Ⅴ级 (${evaluation.tLoss.toFixed(4)})`,
                color: '#B2182B',
                fontSize: 10,
                position: 'insideStartBottom',
              },
            },
            {
              yAxis: evaluation.t0Mean,
              lineStyle: { color: '#636363', type: 'dotted', width: 1 },
              label: {
                formatter: `T0 均值 (${evaluation.t0Mean.toFixed(3)})`,
                color: '#636363',
                fontSize: 10,
                position: 'insideStartTop',
              },
            },
          ],
        },
      },
      {
        name: '阶段均值',
        type: 'line',
        xAxisIndex: 1,
        yAxisIndex: 1,
        data: means,
        symbol: 'circle',
        symbolSize: 8,
        lineStyle: { color: '#084081', width: style.lineWidth + 0.6 },
        itemStyle: { color: '#084081' },
        label: {
          show: style.showLabels,
          position: 'bottom',
          color: '#084081',
          fontWeight: 700,
          fontSize: style.fontSize - 1,
          formatter: (params) => Number(params.value).toFixed(3),
        },
      },
    ],
    graphic: [
      {
        type: 'text',
        left: '10%',
        top: 68 + headerShift,
        style: { text: '盈利高效区 (GPR > 0)', fill: '#1B7837', font: `650 12px ${style.fontFamily}` },
      },
      {
        type: 'text',
        left: '26%',
        top: 68 + headerShift,
        style: { text: '亏损低效区 (GPR ≤ 0)', fill: '#B2182B', font: `650 12px ${style.fontFamily}` },
      },
      {
        type: 'text',
        left: '42%',
        top: 68 + headerShift,
        style: { text: '全周期对照', fill: '#4D4D4D', font: `650 12px ${style.fontFamily}` },
      },
    ],
    legend: legendBlock(style, { data: ['阶段最优模式 Emax', '阶段均值'] }),
  } as EChartsOption
}

export function buildPaperWeightOption(
  evaluation: EvaluationResult,
  winrate: Record<string, Record<string, number>>,
  style: FigureStyle,
  sampleCount: number,
): EChartsOption {
  const stageLabels = WEIGHT_STAGE_ORDER.map((id) => {
    const stage = evaluation.stages.find((item) => item.id === id)
    const short = stage?.label.match(/\((.+)\)/)?.[1] ?? ''
    return short ? `${id}\n${short}` : id
  })
  const indicators = ['CCP', 'TSC', 'CNI', 'ICP', 'INP']
  const weightSeries = indicators.map((name) => ({
    name,
    type: 'bar' as const,
    stack: 'weight',
    xAxisIndex: 0,
    yAxisIndex: 0,
    barWidth: '56%',
    itemStyle: { color: PAPER_WEIGHT_COLORS[name], borderColor: '#FFFFFF', borderWidth: 0.7 },
    label: {
      show: style.showLabels,
      color: '#FFFFFF',
            fontSize: 11,
            fontWeight: 700,
            formatter: (params: { value?: number }) => {
              const value = Number(params.value ?? 0)
              return value >= 9 ? `${value.toFixed(1)}%` : ''
            },
    },
    data: WEIGHT_STAGE_ORDER.map((id) => {
      const stage = evaluation.stages.find((item) => item.id === id)
      if (!stage) return 0
      const aligned = alignedWeights(stage).find((item) => item.name === name)
      return Number(((aligned?.value ?? 0) * 100).toFixed(2))
    }),
  }))

  const winSeries = MC_MODE_ORDER.map((mode) => ({
    name: mode,
    type: 'bar' as const,
    stack: 'win',
    xAxisIndex: 1,
    yAxisIndex: 1,
    barWidth: '56%',
    itemStyle: { color: PAPER_MODE_COLORS[mode], borderColor: '#FFFFFF', borderWidth: 0.7 },
    label: {
      show: style.showLabels,
      color: ['LD-100', 'CF', 'CP', 'LD-120'].includes(mode) ? '#FFFFFF' : '#1A1A1A',
            fontSize: 11,
            fontWeight: 700,
            lineHeight: 14,
            formatter: (params: { value?: number }) => {
              const value = Number(params.value ?? 0)
              return value >= 9 ? `${mode}\n${value.toFixed(1)}%` : ''
            },
    },
    data: WEIGHT_STAGE_ORDER.map((id) => Number((winrate[id]?.[mode] ?? 0).toFixed(2))),
  }))

  const slot = legendSlot(style)
  const topBand = legendBand(style, MC_MODE_ORDER.length, 'top')
  const bottomBand = legendBand(style, MC_MODE_ORDER.length, 'bottom')
  const subtitleTop = 28
  const legendTop = subtitleTop + style.fontSize + 14
  const gridTop = slot === 'top' ? legendTop + topBand + 12 : 72
  const gridBottom = 68 + (slot === 'bottom' ? bottomBand + 16 : 8)
  const panelRight = slot === 'right' ? 128 : 36

  return {
    backgroundColor: '#FFFFFF',
    animation: false,
    title: [
      {
        text: style.title || '改进 CRITIC 客观权重与蒙特卡洛全局胜率',
        left: 'center',
        top: 4,
        textStyle: { fontSize: style.titleSize, fontWeight: 650, fontFamily: style.fontFamily },
      },
      {
        text: '(a) 各阶段改进 CRITIC 客观权重分布',
        left: '25%',
        top: subtitleTop,
        textAlign: 'center',
        textStyle: { fontSize: style.fontSize + 1, fontWeight: 650, fontFamily: style.fontFamily },
      },
      {
        text: `(b) ${sampleCount.toLocaleString('zh-CN')} 次蒙特卡洛全局胜率`,
        left: slot === 'right' ? '70%' : '75%',
        top: subtitleTop,
        textAlign: 'center',
        textStyle: { fontSize: style.fontSize + 1, fontWeight: 650, fontFamily: style.fontFamily },
      },
    ],
    tooltip: { trigger: 'axis' },
    legend: style.showLegend
      ? slot === 'right'
        ? [
            {
              data: indicators,
              right: 8,
              top: '18%',
              orient: 'vertical',
              itemWidth: 10,
              itemHeight: 8,
              textStyle: { fontSize: 11, fontFamily: style.fontFamily },
            },
            {
              data: MC_MODE_ORDER,
              right: 8,
              top: '52%',
              orient: 'vertical',
              itemWidth: 10,
              itemHeight: 8,
              textStyle: { fontSize: 11, fontFamily: style.fontFamily },
            },
          ]
        : [
            {
              data: indicators,
              top: slot === 'top' ? legendTop : undefined,
              bottom: slot === 'bottom' ? 10 : undefined,
              left: '6%',
              itemWidth: 10,
              itemHeight: 8,
              textStyle: { fontSize: 11, fontFamily: style.fontFamily },
            },
            {
              data: MC_MODE_ORDER,
              top: slot === 'top' ? legendTop : undefined,
              bottom: slot === 'bottom' ? 10 : undefined,
              left: '52%',
              itemWidth: 10,
              itemHeight: 8,
              textStyle: { fontSize: 11, fontFamily: style.fontFamily },
            },
          ]
      : { show: false },
    grid: [
      { left: 64, right: slot === 'right' ? '58%' : '54%', top: gridTop, bottom: gridBottom },
      { left: slot === 'right' ? '54%' : '58%', right: panelRight, top: gridTop, bottom: gridBottom },
    ],
    xAxis: [
      {
        type: 'category',
        data: stageLabels,
        gridIndex: 0,
        ...axisCommon(style),
        axisLabel: { ...axisCommon(style).axisLabel, interval: 0, lineHeight: 14 },
        splitLine: { show: false },
      },
      {
        type: 'category',
        data: stageLabels,
        gridIndex: 1,
        ...axisCommon(style),
        axisLabel: { ...axisCommon(style).axisLabel, interval: 0, lineHeight: 14 },
        splitLine: { show: false },
      },
    ],
    yAxis: [
      {
        type: 'value',
        gridIndex: 0,
        min: 0,
        max: 114,
        name: style.ylabel || '改进 CRITIC 客观权重 (%)',
        nameLocation: 'middle',
        nameGap: 38,
        ...axisCommon(style),
      },
      {
        type: 'value',
        gridIndex: 1,
        min: 0,
        max: 118,
        name: style.y2label || '全局最优胜率 Popt (%)',
        nameLocation: 'middle',
        nameGap: 38,
        ...axisCommon(style),
      },
    ],
    series: [...weightSeries, ...winSeries],
  } as EChartsOption
}

function buildGroupedBar(sheet: Sheet, style: FigureStyle): EChartsOption {
  const categories = sheet.rows.map((row) => row[0] ?? '')
  const seriesNames = ['对照组', '实验组']
  const colors = colorsOf(style)
  const means = [numericColumn(sheet, 1), numericColumn(sheet, 3)]
  const errors = [numericColumn(sheet, 2), numericColumn(sheet, 4)]
  const scale = style.errorType === 'SE' ? 1 / Math.sqrt(3) : 1

  const barSeries = seriesNames.map((name, seriesIndex) => ({
    name,
    type: 'bar' as const,
    data: means[seriesIndex],
    barGap: '30%',
    barCategoryGap: '36%',
    itemStyle: { color: colors[seriesIndex] },
    label: { show: false },
  }))

  const errorSeries = seriesNames.map((name, seriesIndex) => ({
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
      const layout = api.barLayout({ count: 2, barGap: '30%', barCategoryGap: '36%' })
      const center = api.coord([categoryIndex, value])
      const x = center[0] + (layout[seriesIndex]?.offsetCenter ?? 0)
      const high = [x, api.coord([categoryIndex, value + err])[1]]
      const low = [x, api.coord([categoryIndex, value - err])[1]]
      const half = 5
      return {
        type: 'group',
        children: [
          {
            type: 'line',
            shape: { x1: high[0], y1: high[1], x2: low[0], y2: low[1] },
            style: { stroke: '#1A1A1A', lineWidth: 1 },
          },
          {
            type: 'line',
            shape: { x1: high[0] - half, y1: high[1], x2: high[0] + half, y2: high[1] },
            style: { stroke: '#1A1A1A', lineWidth: 1 },
          },
          {
            type: 'line',
            shape: { x1: low[0] - half, y1: low[1], x2: low[0] + half, y2: low[1] },
            style: { stroke: '#1A1A1A', lineWidth: 1 },
          },
        ],
      }
    },
    data: means[seriesIndex],
    z: 10,
  }))

  const starSeries = {
    name: '显著性',
    type: 'scatter' as const,
    symbolSize: 1,
    itemStyle: { color: 'transparent' },
    label: {
      show: true,
      formatter: (params: { dataIndex: number }) => sheet.rows[params.dataIndex]?.[5] ?? '',
      color: '#1A1A1A',
      fontSize: style.fontSize,
      fontWeight: 700,
      offset: [0, -8],
    },
    data: categories.map((_, index) => {
      const top = Math.max(means[0][index] + errors[0][index], means[1][index] + errors[1][index])
      return [index, top + 1.6]
    }),
  }

  const layout = cartesianLayout(style, { legendItems: seriesNames.length, extraTop: 16 })
  return {
    backgroundColor: '#FFFFFF',
    title: titleBlock(style),
    tooltip: { trigger: 'axis' },
    legend: { ...legendBlock(style), data: seriesNames },
    grid: layout.grid,
    xAxis: {
      type: 'category',
      data: categories,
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
      ...axisCommon(style),
    },
    series: [...barSeries, ...errorSeries, starSeries],
  } as EChartsOption
}

function buildMultiLine(sheet: Sheet, style: FigureStyle): EChartsOption {
  const x = sheet.rows.map((row) => row[0] ?? '')
  const colors = colorsOf(style)
  const series: EChartsOption['series'] = []
  for (let col = 1; col < sheet.columns.length; col += 3) {
    const name = sheet.columns[col]
    const color = colors[((col - 1) / 3) % colors.length]
    const values = numericColumn(sheet, col)
    const lower = numericColumn(sheet, col + 1)
    const upper = numericColumn(sheet, col + 2)
    series.push({
      name: '',
      type: 'line',
      data: lower,
      lineStyle: { opacity: 0 },
      stack: `ci-${name}`,
      symbol: 'none',
      silent: true,
      tooltip: { show: false },
    })
    series.push({
      name: '',
      type: 'line',
      data: upper.map((value, index) => value - lower[index]),
      lineStyle: { opacity: 0 },
      stack: `ci-${name}`,
      symbol: 'none',
      areaStyle: { color, opacity: 0.16 },
      silent: true,
      tooltip: { show: false },
    })
    series.push({
      name,
      type: 'line',
      data: values,
      symbol: 'circle',
      symbolSize: 6,
      lineStyle: { width: style.lineWidth, color },
      itemStyle: { color },
      label: {
        show: style.showLabels,
        fontSize: style.fontSize - 1,
        formatter: (params) => Number(params.value).toFixed(1),
      },
    })
  }
  const legendNames = sheet.columns.filter((_, index) => index > 0 && (index - 1) % 3 === 0)
  const layout = cartesianLayout(style, { legendItems: legendNames.length })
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
  const scatter = groups.flatMap((group, index) =>
    group.values.map((value, point) => [index + ((point % 5) - 2) * 0.04, value]),
  )
  const means = groups.map((group, index) => [index, mean(group.values)])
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
        itemStyle: { color: colors[1], borderColor: colors[3], borderWidth: 1.2 },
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
  const bins = 10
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
    series.push({
      name: `${group.name} 直方图`,
      type: 'bar',
      data: centers.map((center, bin) => [center, density[bin]]),
      barWidth: '70%',
      itemStyle: { color: colors[index % colors.length], opacity: 0.28 },
    })
    series.push({
      name: `${group.name} 核密度`,
      type: 'line',
      data: grid.map((x, point) => [x, gaussianKde(group.values, grid)[point]]),
      showSymbol: false,
      smooth: true,
      lineStyle: { width: style.lineWidth, color: colors[index % colors.length] },
    })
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
        value: [x, y, Number(value.toFixed(3))],
        itemStyle: strong ? { borderColor: '#1A1A1A', borderWidth: 1.6 } : undefined,
        label: {
          color: Math.abs(value) > 0.55 ? '#FFFFFF' : '#1A1A1A',
          formatter: value.toFixed(2),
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
      return `${labels[value[1]]} × ${labels[value[0]]}<br/>r = ${value[2]}`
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
        label: { show: style.showLabels, fontSize: style.fontSize, fontFamily: style.fontFamily },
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
      text: `R² = ${r2.toFixed(3)}`,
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
        },
      },
      {
        name: `拟合 R²=${fit.r2.toFixed(3)}`,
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
          lineStyle: { width: style.lineWidth, color: colors[index % colors.length] },
          itemStyle: { color: colors[index % colors.length] },
          areaStyle: { color: colors[index % colors.length], opacity: 0.12 },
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
        top: titleBand(style) + 12,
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

export function buildOption(
  templateId: TemplateId,
  sheet: Sheet,
  style: FigureStyle,
): EChartsOption {
  switch (templateId) {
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

export function buildSurfacePayload(sheet: Sheet, style: FigureStyle) {
  const x = sheet.columns.slice(1).map((name) => Number(String(name).replace(/[^\d.]/g, '')) || 0)
  const y = sheet.rows.map((row) => parseNumber(row[0] ?? '') ?? 0)
  const z = sheet.rows.map((row) => sheet.columns.slice(1).map((_, index) => parseNumber(row[index + 1] ?? '') ?? 0))
  const colorscale = style.continuousColormap === 'YlGnBu' ? 'YlGnBu' : 'Viridis'
  return {
    data: [
      {
        type: 'surface',
        x,
        y,
        z,
        colorscale,
        colorbar: { title: style.y2label || '响应值', thickness: 12 },
        contours: { z: { show: true, usecolormap: true, project: { z: true } } },
      },
    ],
    layout: {
      title: {
        text: style.subtitle ? `${style.title}<br><sup>${style.subtitle}</sup>` : style.title,
        font: { family: style.fontFamily, size: style.titleSize + 2 },
      },
      paper_bgcolor: '#FFFFFF',
      plot_bgcolor: '#FFFFFF',
      margin: { l: 8, r: 8, t: style.subtitle ? 72 : 56, b: 12 },
      scene: {
        xaxis: { title: { text: style.xlabel || 'X' }, backgroundcolor: '#FFFFFF', gridcolor: '#E5E5E5' },
        yaxis: { title: { text: style.ylabel || '时间 (min)' }, backgroundcolor: '#FFFFFF', gridcolor: '#E5E5E5' },
        zaxis: { title: { text: style.y2label || '驱替效率 (%)' }, backgroundcolor: '#FFFFFF', gridcolor: '#E5E5E5' },
        camera: { eye: { x: 1.5, y: 1.4, z: 1.1 } },
      },
      font: { family: style.fontFamily, size: style.fontSize + 2 },
    },
  }
}
