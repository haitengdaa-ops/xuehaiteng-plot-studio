import assert from 'node:assert/strict'
import { figureOption, figurePlotly } from '../src/charts/figureContent'
import { defaultSheet, TEMPLATES } from '../src/data/templates'
import { defaultStyle } from '../src/theme/presets'
import { buildPythonCode } from '../src/export/pythonCode'
import { patchSeriesChartStyle } from '../src/charts/chartStyles'
import { styleElements } from '../src/charts/styleElements'
import { clonePaperStages } from '../src/data/paper'
import { evaluatePaper } from '../src/engine/evaluate'
import { figureRenderSize } from '../src/charts/figureSizing'

const stages = clonePaperStages()
const evaluation = evaluatePaper(stages)
const context = { stages, evaluation, winrate: {}, sampleCount: 20000 }

for (const template of TEMPLATES) {
  const style = defaultStyle(template.id)
  const sheet = defaultSheet(template.id)
  const elements = styleElements(template.id, sheet, style)
  assert.ok(elements.length > 0, template.id + ' needs styleable elements')
  if (template.engine === 'plotly') {
    const payload = figurePlotly(template.id, sheet, style)
    assert.ok(payload.data.length > 0, template.id)
    continue
  }
  const option = figureOption(template.id, sheet, style, context, figureRenderSize(style))
  assert.ok(option.series, template.id + ' renders')
}

const pcaSheet = defaultSheet('pca-biplot')
const pcaStyle = defaultStyle('pca-biplot')
const pcaElements = styleElements('pca-biplot', pcaSheet, pcaStyle)
assert.ok(pcaElements.some((item) => item.key === '样本得分' && item.markers))
assert.ok(pcaElements.some((item) => item.key.includes('压力') && item.key.includes('载荷') && item.arrows))
assert.equal(pcaElements.some((item) => item.key === '压力'), false)

const loading = pcaElements.find((item) => item.key.includes('压力') && item.arrows)!
const styled = patchSeriesChartStyle(pcaStyle, loading.key, {
  lineType: 'double',
  lineWidth: 2.4,
  color: '#AA3344',
  opacity: 0.8,
  arrowHead: 'open',
  arrowSize: 14,
  marker: 'diamond',
  markerSize: 9,
})
const pca = figureOption('pca-biplot', pcaSheet, styled, context, figureRenderSize(pcaStyle))
const pcaSeries = pca.series as Array<Record<string, unknown>>
const load = pcaSeries.find((row) => String(row.name ?? '').includes('压力') && String(row.name ?? '').includes('载荷'))
assert.ok(load)
assert.equal((load.lineStyle as { color?: string }).color, '#AA3344')
assert.equal((load.lineStyle as { width?: number }).width, 2.4)
assert.equal(load.doubleStroke, true)
assert.equal(load.arrowHead, 'open')
assert.ok(pcaSeries.some((row) => row.type === 'custom' && row.legendHoverLink === false))

const base = figureOption('pca-biplot', pcaSheet, pcaStyle, context, figureRenderSize(pcaStyle))
const xAxis = (Array.isArray(base.xAxis) ? base.xAxis[0] : base.xAxis) as { min?: number; max?: number; name?: string; axisLabel?: { show?: boolean } }
const yAxis = (Array.isArray(base.yAxis) ? base.yAxis[0] : base.yAxis) as { min?: number; max?: number; name?: string; axisLabel?: { show?: boolean } }
assert.ok(xAxis.min != null && xAxis.max != null && yAxis.min != null && yAxis.max != null)
assert.notEqual(Number((xAxis.max! - xAxis.min!).toFixed(3)), Number((yAxis.max! - yAxis.min!).toFixed(3)))
assert.ok(yAxis.max! < 2.2, 'PCA y limit should follow scores and loadings, not the shared x span')
assert.equal(xAxis.axisLabel?.show, true)
assert.equal(yAxis.axisLabel?.show, true)
assert.ok(String(xAxis.name ?? '').includes('PC1'))
assert.ok(String(yAxis.name ?? '').includes('PC2'))

const pointsOnly = figureOption('pca-biplot', pcaSheet, patchSeriesChartStyle(pcaStyle, loading.key, { lineType: 'none', marker: 'circle' }), context, figureRenderSize(pcaStyle))
const pointLoad = (pointsOnly.series as Array<Record<string, unknown>>).find((row) => String(row.name ?? '').includes('压力') && String(row.name ?? '').includes('载荷'))
assert.equal((pointLoad?.lineStyle as { width?: number } | undefined)?.width, 0)
assert.equal(pointLoad?.showSymbol, true)

const vector = styleElements('vector-scalar-field', defaultSheet('vector-scalar-field'), defaultStyle('vector-scalar-field'))
assert.ok(vector.some((item) => item.arrows && item.key.includes('矢量')))

const sankey = styleElements('sankey', defaultSheet('sankey'), defaultStyle('sankey'))
assert.ok(sankey.some((item) => item.key === '流向连线'))

const radarStyle = patchSeriesChartStyle(defaultStyle('radar'), defaultSheet('radar').columns[1], { lineType: 'dashdot', lineWidth: 3.4, color: '#AA3344' })
const radar = figureOption('radar', defaultSheet('radar'), radarStyle, context, { width: 720, height: 456 })
const radarItem = (((radar.series as Array<Record<string, unknown>>)[0].data as Array<Record<string, unknown>>)[0].lineStyle as { width?: number; type?: unknown; color?: string })
assert.equal(radarItem.width, 3.4)
assert.equal(radarItem.color, '#AA3344')
assert.deepEqual(radarItem.type, [8, 4, 2, 4])
const radarLegend = (radar.legend as { data?: Array<string | { name?: string; icon?: string }> }).data ?? []
assert.ok(radarLegend.some((item) => typeof item !== 'string' && item.icon))

const sankeyStyle = patchSeriesChartStyle(defaultStyle('sankey'), '流向连线', { color: '#AA3344', opacity: 0.8 })
const sankeyOption = figureOption('sankey', defaultSheet('sankey'), sankeyStyle, context, { width: 720, height: 456 })
const sankeySeries = (sankeyOption.series as Array<Record<string, unknown>>)[0]
assert.equal((sankeySeries.lineStyle as { color?: string; opacity?: number }).color, '#AA3344')
assert.equal((sankeySeries.lineStyle as { opacity?: number }).opacity, 0.8)

const bubbleStyle = patchSeriesChartStyle(defaultStyle('bubble-regression'), '样本', { color: '#AA3344', marker: 'diamond', markerSize: 12 })
const bubble = figureOption('bubble-regression', defaultSheet('bubble-regression'), bubbleStyle, context, { width: 720, height: 456 })
const bubbleScatter = (bubble.series as Array<Record<string, unknown>>).find((row) => row.name === '样本')
assert.equal((bubbleScatter?.itemStyle as { color?: string } | undefined)?.color, '#AA3344')
assert.equal(bubbleScatter?.symbol, 'diamond')

const heatStyle = patchSeriesChartStyle(defaultStyle('corr-heatmap'), '网格描边', { color: '#AA3344', lineWidth: 2.4 })
const heat = figureOption('corr-heatmap', defaultSheet('corr-heatmap'), heatStyle, context, { width: 720, height: 456 })
assert.equal(((heat.series as Array<Record<string, unknown>>)[0].itemStyle as { borderColor?: string }).borderColor, '#AA3344')

const bandStyle = patchSeriesChartStyle(defaultStyle('multi-line-ci'), `${defaultSheet('multi-line-ci').columns[1]}误差带`, { color: '#AA3344', opacity: 0.4 })
const bandOption = figureOption('multi-line-ci', defaultSheet('multi-line-ci'), bandStyle, context, { width: 720, height: 456 })
const bandSeries = (bandOption.series as Array<Record<string, unknown>>).find((row) => row.areaStyle && String(row.stack ?? '').startsWith('ci-'))
assert.equal((bandSeries?.areaStyle as { color?: string; opacity?: number } | undefined)?.color, '#AA3344')
assert.equal((bandSeries?.areaStyle as { opacity?: number } | undefined)?.opacity, 0.4)

const dashedLegend = figureOption('pca-biplot', pcaSheet, patchSeriesChartStyle(pcaStyle, loading.key, { lineType: 'dashed' }), context, figureRenderSize(pcaStyle))
const dashedLegendData = (dashedLegend.legend as { data?: Array<string | { icon?: string }> }).data ?? []
assert.ok(dashedLegendData.some((item) => typeof item !== 'string' && Boolean(item.icon)))

const python = buildPythonCode('pca-biplot', pcaSheet, styled, [])
assert.ok(python.includes('arrowHead') || python.includes('arrow'))
assert.ok(python.includes('#AA3344'))
const chartStyleLine = python.split('\n').find((line) => line.startsWith('chart_style = ')) ?? ''
assert.equal(chartStyleLine.includes(':true'), false)
assert.equal(chartStyleLine.includes(':false'), false)

const fitPython = buildPythonCode('bubble-regression', defaultSheet('bubble-regression'), patchSeriesChartStyle(defaultStyle('bubble-regression'), '拟合线', { lineType: 'dashed', color: '#225588' }), [])
assert.ok(fitPython.includes('拟合线'))
assert.ok(fitPython.includes('样本'))
const bandPython = buildPythonCode('multi-line-ci', defaultSheet('multi-line-ci'), bandStyle, [])
assert.ok(bandPython.includes('误差带'))
assert.ok(bandPython.includes('#AA3344'))

console.log('Element line styles, PCA axes and export checks passed')
