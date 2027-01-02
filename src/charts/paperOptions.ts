import { formatDataNumber } from './elementStyles'
import type { EChartsOption } from 'echarts'
import {
  HEATMAP_ROW_ORDER,
  HEATMAP_STAGE_ORDER,
  MC_MODE_ORDER,
  WEIGHT_STAGE_ORDER,
} from '../data/paper'
import { alignedWeights, type EvaluationResult } from '../engine/evaluate'
import type { FigureStyle, PaperStage } from '../types'
import { cartesianLayout, legendOption, legendSlot, titleBand } from './layout'
import { linePaint, resolveSeriesChartStyle } from './chartStyles'
import { echartsDash, echartsLineDash } from './lineStyles'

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

function titleBlock(style: FigureStyle, fallback: string): EChartsOption['title'] {
  return {
    text: style.title || fallback,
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

function stageLabels(evaluation: EvaluationResult) {
  return WEIGHT_STAGE_ORDER.map((id) => {
    const stage = evaluation.stages.find((item) => item.id === id)
    const short = stage?.label.match(/\((.+)\)/)?.[1] ?? ''
    return short ? `${id}\n${short}` : id
  })
}

export function buildPaperHeatmapOption(
  evaluation: EvaluationResult,
  stages: PaperStage[],
  style: FigureStyle,
): EChartsOption {
  const stageMap = new Map(evaluation.stages.map((stage) => [stage.id, stage]))
  const gradeMap = new Map(evaluation.stages.map((stage, index) => [stage.id, evaluation.grades[index]]))
  const cellSize = Math.max(9, style.fontSize - 1)
  const heatData: Array<{
    value: [number, number, number]
    label: { color: string; fontWeight: number; fontSize: number; lineHeight: number; fontFamily: string; formatter: string }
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
          fontSize: cellSize,
          lineHeight: cellSize + 3,
          fontFamily: style.fontFamily,
          formatter: `${formatDataNumber(value,style)}\n(${grade})`,
        },
      })
    })
  })

  const extra = Math.max(0, style.fontSize - 12)
  const zoneBand = style.fontSize + 16
  const gridTop = titleBand(style) + zoneBand + 4
  const gridBottom = 48 + extra * 2
  const gridLeft = 78 + extra * 2
  const gridRight = 78 + extra * 2

  return {
    backgroundColor: '#FFFFFF',
    animation: false,
    title: titleBlock(style, '跨阶段统一综合指数 E 与 Fisher-Jenks 分级'),
    tooltip: { trigger: 'item' },
    grid: { left: gridLeft, right: gridRight, top: gridTop, bottom: gridBottom },
    xAxis: {
      type: 'category',
      triggerEvent: true,
      data: HEATMAP_STAGE_ORDER.map((id) => stages.find((stage) => stage.id === id)?.shortLabel.replace('\n', ' ') ?? id),
      axisTick: { show: false },
      axisLabel: { fontSize: style.fontSize, fontFamily: style.fontFamily, interval: 0, color: '#1A1A1A', triggerEvent: true },
      splitArea: { show: false },
    },
    yAxis: {
      type: 'category',
      triggerEvent: true,
      data: HEATMAP_ROW_ORDER,
      inverse: true,
      axisTick: { show: false },
      axisLabel: { fontSize: style.fontSize, fontFamily: style.fontFamily, fontWeight: 650, color: '#1A1A1A', triggerEvent: true },
    },
    visualMap: {
      min: 0,
      max: 0.75,
      calculable: false,
      orient: 'vertical',
      right: 10,
      top: 'middle',
      itemWidth: 12,
      itemHeight: 148,
      text: ['高', '低'],
      inRange: { color: style.continuousColormap === 'Viridis' ? VIRIDIS : YLGNBU },
      textStyle: { fontSize: Math.max(8, style.fontSize - 1), fontFamily: style.fontFamily },
    },
    series: [
      {
        type: 'heatmap',
        data: heatData,
        label: {
          show: style.chartOptions?.heatLabels ?? style.showLabels,
          fontSize: cellSize,
          fontFamily: style.fontFamily,
          lineHeight: cellSize + 3,
        },
        itemStyle: { borderColor: '#FFFFFF', borderWidth: 1 },
        emphasis: { itemStyle: { shadowBlur: 0 } },
      },
      {
        name: '分区界线',
        type: 'custom',
        silent: true,
        clip: false,
        data: [
          { value: [1.5], itemStyle: { color: '#D95F02' } },
          { value: [3.5], itemStyle: { color: '#4D4D4D' } },
        ],
        renderItem: (params: { dataIndex: number }, api: {
          value: (dim: number) => number
          coord: (value: number[]) => number[]
        }) => {
          const boundary = Number(api.value(0))
          const left = Math.floor(boundary)
          const right = Math.ceil(boundary)
          const x = (api.coord([left, 0])[0] + api.coord([right, 0])[0]) / 2
          const topCenter = api.coord([0, 0])[1]
          const nextCenter = api.coord([0, 1])[1]
          const half = Math.abs(nextCenter - topCenter) / 2
          const yTop = topCenter - half
          const yBottom = api.coord([0, HEATMAP_ROW_ORDER.length - 1])[1] + half
          const dashed = params.dataIndex === 0
          const key = dashed ? '分区界线' : '阶段分界'
          const spec = resolveSeriesChartStyle(style, key, dashed ? 0 : 1)
          const paint = linePaint(style, key, dashed ? 0 : 1, dashed ? 'dashed' : 'solid')
          const fallback = dashed ? '#D95F02' : '#4D4D4D'
          return {
            type: 'line',
            shape: { x1: x, y1: yTop, x2: x, y2: yBottom },
            style: {
              stroke: style.seriesChartStyles?.[key]?.color || fallback,
              lineWidth: paint.hidden ? 0 : (style.seriesChartStyles?.[key]?.lineWidth ?? (dashed ? 1.6 : 1.4)),
              lineDash: echartsLineDash(paint.lineType) ?? (dashed && !style.seriesChartStyles?.[key]?.lineType ? [6, 4] : undefined),
              opacity: spec.opacity ?? 1,
            },
          }
        },
      },
      {
        type: 'custom',
        silent: true,
        clip: false,
        data: [
          { value: [0, 1], name: '盈利高效区 (GPR > 0)', itemStyle: { color: '#1B7837' } },
          { value: [2, 3], name: '亏损低效区 (GPR ≤ 0)', itemStyle: { color: '#B2182B' } },
          { value: [4, 4], name: '全周期对照', itemStyle: { color: '#4D4D4D' } },
        ],
        renderItem: (
          params: { dataIndex: number },
          api: {
            value: (dim: number) => number
            coord: (value: number[]) => number[]
          },
        ) => {
          const zones = [
            { text: '盈利高效区 (GPR > 0)', color: '#1B7837' },
            { text: '亏损低效区 (GPR ≤ 0)', color: '#B2182B' },
            { text: '全周期对照', color: '#4D4D4D' },
          ]
          const zone = zones[params.dataIndex]
          const from = Number(api.value(0))
          const to = Number(api.value(1))
          const x = (api.coord([from, 0])[0] + api.coord([to, 0])[0]) / 2
          const topCenter = api.coord([0, 0])[1]
          const nextCenter = api.coord([0, 1])[1]
          const half = Math.abs(nextCenter - topCenter) / 2
          return {
            type: 'text',
            style: {
              text: zone.text,
              x,
              y: topCenter - half - 8,
              align: 'center',
              verticalAlign: 'bottom',
              fill: zone.color,
              font: `650 ${style.fontSize}px ${style.fontFamily}`,
            },
          }
        },
      },
    ],
  } as EChartsOption
}

export function buildStageDecayOption(
  evaluation: EvaluationResult,
  stages: PaperStage[],
  style: FigureStyle,
): EChartsOption {
  const concIds = ['S1', 'S2', 'S3', 'S4'] as const
  const xLabels = concIds.map((id) => stages.find((stage) => stage.id === id)?.shortLabel.replace('\n', ' ') ?? id)
  const layout = cartesianLayout(style, { legendItems: 2, extraTop: 8, extraLeft: 18, extraRight: 108 })
  const labelSize = Math.max(8, style.fontSize - 1)
  return {
    backgroundColor: '#FFFFFF',
    animation: false,
    title: titleBlock(style, '阶段均值衰减与最优停注窗口'),
    tooltip: { trigger: 'axis' },
    legend: legendOption(style, { data: ['阶段最优模式 Emax', '阶段均值'] }) as EChartsOption['legend'],
    grid: layout.grid,
    xAxis: {
      type: 'category',
      data: xLabels,
      name: style.xlabel,
      nameLocation: 'middle',
      nameGap: layout.xNameGap,
      boundaryGap: true,
      ...axisCommon(style),
      splitLine: { show: false },
    },
    yAxis: {
      type: 'value',
      min: 0,
      max: 0.9,
      interval: 0.15,
      name: style.ylabel || '综合评价指数 E',
      nameLocation: 'middle',
      nameGap: layout.yNameGap,
      ...axisCommon(style),
    },
    series: [
      {
        name: '阶段最优模式 Emax',
        type: 'line',
        data: evaluation.stageMax,
        symbol: 'rect',
        symbolSize: 7,
        lineStyle: { color: '#2B8CBE', width: style.lineWidth, type: 'dashed' },
        itemStyle: { color: '#2B8CBE' },
        label: {
          show: style.chartOptions?.heatLabels ?? style.showLabels,
          position: 'top',
          color: '#2B8CBE',
          fontSize: labelSize,
          fontFamily: style.fontFamily,
          backgroundColor: 'rgba(255,255,255,0.72)',
          formatter: (params: { value?: number }) => formatDataNumber(params.value,style),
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
              lineStyle: { color: style.seriesChartStyles?.['Ⅰ/Ⅱ级']?.color || '#1B7837', type: echartsDash(linePaint(style, 'Ⅰ/Ⅱ级', 0, 'dotted').lineType), width: linePaint(style, 'Ⅰ/Ⅱ级', 0, 'dotted').width || 1.15, opacity: resolveSeriesChartStyle(style, 'Ⅰ/Ⅱ级', 0).opacity },
              label: {
                formatter: `Ⅰ/Ⅱ级 (${formatDataNumber(evaluation.tProfitHigh,style)})`,
                color: '#1B7837',
                fontSize: labelSize,
                fontFamily: style.fontFamily,
                position: 'end',
              },
            },
            {
              yAxis: evaluation.tProfitLow,
              lineStyle: { color: style.seriesChartStyles?.['Ⅱ/Ⅲ级']?.color || '#D95F02', type: echartsDash(linePaint(style, 'Ⅱ/Ⅲ级', 1, 'dashed').lineType), width: linePaint(style, 'Ⅱ/Ⅲ级', 1, 'dashed').width || 1.1, opacity: resolveSeriesChartStyle(style, 'Ⅱ/Ⅲ级', 1).opacity },
              label: {
                formatter: `Ⅱ/Ⅲ级 (${formatDataNumber(evaluation.tProfitLow,style)})`,
                color: '#D95F02',
                fontSize: labelSize,
                fontFamily: style.fontFamily,
                position: 'end',
              },
            },
            {
              yAxis: evaluation.tLoss,
              lineStyle: { color: style.seriesChartStyles?.['Ⅳ/Ⅴ级']?.color || '#B2182B', type: echartsDash(linePaint(style, 'Ⅳ/Ⅴ级', 2, 'dashed').lineType), width: linePaint(style, 'Ⅳ/Ⅴ级', 2, 'dashed').width || 1.1, opacity: resolveSeriesChartStyle(style, 'Ⅳ/Ⅴ级', 2).opacity },
              label: {
                formatter: `Ⅳ/Ⅴ级 (${formatDataNumber(evaluation.tLoss,style)})`,
                color: '#B2182B',
                fontSize: labelSize,
                fontFamily: style.fontFamily,
                position: 'end',
              },
            },
            {
              yAxis: evaluation.t0Mean,
              lineStyle: { color: style.seriesChartStyles?.['T0 均值']?.color || '#636363', type: echartsDash(linePaint(style, 'T0 均值', 3, 'dotted').lineType), width: linePaint(style, 'T0 均值', 3, 'dotted').width || 1, opacity: resolveSeriesChartStyle(style, 'T0 均值', 3).opacity },
              label: {
                formatter: `T0 均值 (${formatDataNumber(evaluation.t0Mean,style)})`,
                color: '#636363',
                fontSize: labelSize,
                fontFamily: style.fontFamily,
                position: 'end',
              },
            },
          ],
        },
      },
      {
        name: '阶段均值',
        type: 'line',
        data: evaluation.stageMeans,
        symbol: 'circle',
        symbolSize: 8,
        lineStyle: { color: '#084081', width: style.lineWidth + 0.6 },
        itemStyle: { color: '#084081' },
        label: {
          show: style.chartOptions?.heatLabels ?? style.showLabels,
          position: 'bottom',
          color: '#084081',
          fontWeight: 700,
          fontSize: labelSize,
          fontFamily: style.fontFamily,
          backgroundColor: 'rgba(255,255,255,0.72)',
          formatter: (params: { value?: number }) => formatDataNumber(params.value,style),
        },
      },
    ],
  } as EChartsOption
}

export function buildCriticWeightOption(evaluation: EvaluationResult, style: FigureStyle): EChartsOption {
  const indicators = ['CCP', 'TSC', 'CNI', 'ICP', 'INP']
  const layout = cartesianLayout(
    { ...style, ylabel: style.ylabel || '改进 CRITIC 客观权重 (%)' },
    { legendItems: indicators.length, extraTop: 6 },
  )
  const labelSize = Math.max(8, style.fontSize - 1)
  return {
    backgroundColor: '#FFFFFF',
    animation: false,
    title: titleBlock(style, '各阶段改进 CRITIC 客观权重分布'),
    tooltip: { trigger: 'axis' },
    legend: legendOption(style, { data: indicators }) as EChartsOption['legend'],
    grid: layout.grid,
    xAxis: {
      type: 'category',
      data: stageLabels(evaluation),
      ...axisCommon(style),
      axisLabel: { ...axisCommon(style).axisLabel, interval: 0, lineHeight: style.fontSize + 3 },
      splitLine: { show: false },
    },
    yAxis: {
      type: 'value',
      min: 0,
      max: 100,
      interval: 20,
      name: style.ylabel || '改进 CRITIC 客观权重 (%)',
      nameLocation: 'middle',
      nameGap: layout.yNameGap,
      ...axisCommon(style),
    },
    series: indicators.map((name) => ({
      name,
      type: 'bar' as const,
      stack: 'weight',
      barWidth: '52%',
      itemStyle: { color: PAPER_WEIGHT_COLORS[name], borderColor: '#FFFFFF', borderWidth: 0.7 },
      label: {
        show: style.showLabels,
        color: '#FFFFFF',
        fontSize: labelSize,
        fontFamily: style.fontFamily,
        fontWeight: 700,
        formatter: (params: { value?: number }) => {
          const value = Number(params.value ?? 0)
          return value >= 9 ? `${formatDataNumber(value,style)}%` : ''
        },
      },
      data: WEIGHT_STAGE_ORDER.map((id) => {
        const stage = evaluation.stages.find((item) => item.id === id)
        if (!stage) return 0
        const aligned = alignedWeights(stage).find((item) => item.name === name)
        return (aligned?.value ?? 0) * 100
      }),
    })),
  } as EChartsOption
}

export function buildMcWinrateOption(
  evaluation: EvaluationResult,
  winrate: Record<string, Record<string, number>>,
  style: FigureStyle,
  sampleCount: number,
): EChartsOption {
  const layout = cartesianLayout(style, { legendItems: MC_MODE_ORDER.length, extraTop: 6 })
  const labelSize = Math.max(8, style.fontSize - 1)
  const slot = legendSlot(style)
  return {
    backgroundColor: '#FFFFFF',
    animation: false,
    title: titleBlock(style, `${sampleCount.toLocaleString('zh-CN')} 次蒙特卡洛全局胜率`),
    tooltip: { trigger: 'axis' },
    legend: legendOption(style, { data: [...MC_MODE_ORDER] }) as EChartsOption['legend'],
    grid: {
      ...layout.grid,
      right: slot === 'right' ? layout.grid.right + 8 : layout.grid.right,
    },
    xAxis: {
      type: 'category',
      data: stageLabels(evaluation),
      ...axisCommon(style),
      axisLabel: { ...axisCommon(style).axisLabel, interval: 0, lineHeight: style.fontSize + 3 },
      splitLine: { show: false },
    },
    yAxis: {
      type: 'value',
      min: 0,
      max: 100,
      interval: 20,
      name: style.y2label || style.ylabel || '全局最优胜率 Popt (%)',
      nameLocation: 'middle',
      nameGap: layout.yNameGap,
      ...axisCommon(style),
    },
    series: MC_MODE_ORDER.map((mode) => ({
      name: mode,
      type: 'bar' as const,
      stack: 'win',
      barWidth: '52%',
      itemStyle: { color: PAPER_MODE_COLORS[mode], borderColor: '#FFFFFF', borderWidth: 0.7 },
      label: {
        show: style.showLabels,
        color: ['LD-100', 'CF', 'CP', 'LD-120'].includes(mode) ? '#FFFFFF' : '#1A1A1A',
        fontSize: labelSize,
        fontFamily: style.fontFamily,
        fontWeight: 700,
        lineHeight: labelSize + 3,
        formatter: (params: { value?: number }) => {
          const value = Number(params.value ?? 0)
          return value >= 9 ? `${mode}\n${formatDataNumber(value,style)}%` : ''
        },
      },
      data: WEIGHT_STAGE_ORDER.map((id) => (winrate[id]?.[mode] ?? 0)),
    })),
  } as EChartsOption
}
