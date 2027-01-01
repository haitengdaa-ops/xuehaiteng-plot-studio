import assert from 'node:assert/strict'
import { figureOption, figurePlotly } from '../src/charts/figureContent'
import { defaultSheet, TEMPLATES } from '../src/data/templates'
import { defaultStyle } from '../src/theme/presets'
import { buildPythonCode } from '../src/export/pythonCode'
import {
  addChartSeries,
  applyChartPreset,
  chartFamily,
  chartSeriesKeys,
  patchChartOptions,
  patchSeriesChartStyle,
  removeChartSeries,
} from '../src/charts/chartStyles'
import { clonePaperStages } from '../src/data/paper'
import { evaluatePaper } from '../src/engine/evaluate'

const size = { width: 720, height: 456 }
const stages = clonePaperStages()
const evaluation = evaluatePaper(stages)
const context = { stages, evaluation, winrate: {}, sampleCount: 20000 }

for (const template of TEMPLATES) {
  assert.ok(chartFamily(template.id), template.id + ' needs a style family')
}

const barSheet = defaultSheet('grouped-bar-error')
const barBase = defaultStyle('grouped-bar-error')
const stacked = figureOption('grouped-bar-error', barSheet, applyChartPreset(barBase, 'grouped-bar-error', 'stacked'), context, size)
const stackedBars = (stacked.series as Array<Record<string, unknown>>).filter((row) => row.type === 'bar')
assert.ok(stackedBars.every((row) => row.stack === 'groups'))
assert.equal((stacked.series as Array<Record<string, unknown>>).some((row) => String(row.name ?? '').endsWith('误差')), false)

const horizontal = figureOption('grouped-bar-error', barSheet, applyChartPreset(barBase, 'grouped-bar-error', 'horizontal'), context, size)
assert.equal((horizontal.xAxis as { type?: string }).type, 'value')
assert.equal((horizontal.yAxis as { type?: string }).type, 'category')

const hatched = figureOption('grouped-bar-error', barSheet, applyChartPreset(barBase, 'grouped-bar-error', 'hatch'), context, size)
assert.ok((hatched.series as Array<Record<string, unknown>>).some((row) => (row.itemStyle as { decal?: unknown } | undefined)?.decal))
assert.equal((hatched.aria as { decal?: { show?: boolean } } | undefined)?.decal?.show, true)

const grownBar = addChartSeries('grouped-bar-error', barSheet)
assert.equal(chartSeriesKeys('grouped-bar-error', grownBar).length, 3)
assert.equal(chartSeriesKeys('grouped-bar-error', removeChartSeries('grouped-bar-error', grownBar)).length, 2)

const scatterStyle = patchSeriesChartStyle(applyChartPreset(defaultStyle('parity-plot'), 'parity-plot', 'hollow'), defaultSheet('parity-plot').columns[1], {
  marker: 'diamond',
  markerSize: 12,
  markerFilled: false,
})
const scatter = figureOption('parity-plot', defaultSheet('parity-plot'), { ...scatterStyle, chartOptions: { ...scatterStyle.chartOptions, scatterFit: true } }, context, size)
const scatterSeries = (scatter.series as Array<Record<string, unknown>>).find((row) => row.type === 'scatter')
assert.equal(scatterSeries?.symbol, 'diamond')
assert.equal(scatterSeries?.symbolSize, 12)
assert.ok((scatter.series as Array<Record<string, unknown>>).some((row) => String(row.name ?? '').includes('拟合')))

const area = figureOption('stacked-area', defaultSheet('stacked-area'), patchChartOptions(defaultStyle('stacked-area'), { areaMode: 'overlay', areaLine: false, areaOpacity: 0.3 }), context, size)
const areaSeries = (area.series as Array<Record<string, unknown>>).filter((row) => row.type === 'line')
assert.ok(areaSeries.every((row) => row.stack == null))
assert.ok(areaSeries.every((row) => (row.lineStyle as { width?: number }).width === 0))

const box = figureOption('box-scatter', defaultSheet('box-scatter'), applyChartPreset(defaultStyle('box-scatter'), 'box-scatter', 'box'), context, size)
assert.equal((box.series as Array<Record<string, unknown>>).some((row) => row.name === '观测点' || row.name === '均值'), false)

const hist = figureOption('kde-hist', defaultSheet('kde-hist'), patchChartOptions(applyChartPreset(defaultStyle('kde-hist'), 'kde-hist', 'step'), { histBins: 6, histDensity: false }), context, size)
const histSeries = hist.series as Array<Record<string, unknown>>
assert.ok(histSeries.some((row) => row.step === 'middle'))
assert.equal(histSeries.some((row) => String(row.name ?? '').includes('核密度')), false)

const radar = figureOption('radar', defaultSheet('radar'), applyChartPreset(defaultStyle('radar'), 'radar', 'line'), context, size)
const radarData = ((radar.series as Array<Record<string, unknown>>)[0].data as Array<Record<string, unknown>>)
assert.equal(radarData[0].symbol, 'none')
assert.equal(radarData[0].areaStyle, undefined)

const heat = figureOption('corr-heatmap', defaultSheet('corr-heatmap'), applyChartPreset(defaultStyle('corr-heatmap'), 'corr-heatmap', 'cells'), context, size)
assert.equal(((heat.series as Array<Record<string, unknown>>)[0].label as { show?: boolean }).show, false)

const contour = figurePlotly('contour-observations', defaultSheet('contour-observations'), applyChartPreset(defaultStyle('contour-observations'), 'contour-observations', 'surface'))
assert.equal((contour.data[0] as { contours?: { showlines?: boolean } }).contours?.showlines, false)

const paper = figureOption('e-critic-heatmap', defaultSheet('e-critic-heatmap'), applyChartPreset(defaultStyle('e-critic-heatmap'), 'e-critic-heatmap', 'border'), context, size)
assert.equal(((paper.series as Array<Record<string, unknown>>)[0].itemStyle as { borderWidth?: number }).borderWidth, 1)

const advanced = figureOption('raincloud', defaultSheet('raincloud'), patchChartOptions(defaultStyle('raincloud'), { showPoints: false }), context, size)
assert.equal((advanced.series as Array<Record<string, unknown>>).some((row) => String(row.name ?? '').includes('原始点')), false)

const pythonBar = buildPythonCode('grouped-bar-error', barSheet, applyChartPreset(barBase, 'grouped-bar-error', 'hatch'), [])
assert.ok(pythonBar.includes('chart_style'))
assert.ok(pythonBar.includes('hatch'))
const chartStyleLine = pythonBar.split('\n').find((line) => line.startsWith('chart_style = ')) ?? ''
assert.equal(chartStyleLine.includes(':true'), false)
assert.equal(chartStyleLine.includes(':false'), false)

const pythonRadar = buildPythonCode('radar', defaultSheet('radar'), applyChartPreset(defaultStyle('radar'), 'radar', 'line'), [])
assert.ok(pythonRadar.includes('radarFill'))
assert.ok(pythonRadar.includes('radarMarkers'))

const pythonArea = buildPythonCode('stacked-area', defaultSheet('stacked-area'), patchChartOptions(defaultStyle('stacked-area'), { areaMode: 'percent' }), [])
assert.ok(pythonArea.includes('areaMode'))

const pythonHist = buildPythonCode('kde-hist', defaultSheet('kde-hist'), patchChartOptions(defaultStyle('kde-hist'), { histBins: 8 }), [])
assert.ok(pythonHist.includes('histBins'))

const pythonBox = buildPythonCode('box-scatter', defaultSheet('box-scatter'), applyChartPreset(defaultStyle('box-scatter'), 'box-scatter', 'notch'), [])
assert.ok(pythonBox.includes('notch'))

const pythonContour = buildPythonCode('contour-observations', defaultSheet('contour-observations'), applyChartPreset(defaultStyle('contour-observations'), 'contour-observations', 'surface'), [])
assert.ok(pythonContour.includes('showlabels') || pythonContour.includes('contour'))

console.log('Chart family presets, per-series styles, series edits and export checks passed')
