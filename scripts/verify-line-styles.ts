import assert from 'node:assert/strict'
import { figureOption } from '../src/charts/figureContent'
import { defaultSheet } from '../src/data/templates'
import { defaultStyle } from '../src/theme/presets'
import { buildPythonCode } from '../src/export/pythonCode'
import { addLineSeries, applyLinePreset, lineSeriesKeys, patchSeriesLineStyle, removeLineSeries } from '../src/charts/lineStyles'

const sheet = defaultSheet('multi-line-ci')
const base = defaultStyle('multi-line-ci')
const size = { width: 720, height: 456 }
const context = { stages: [] }
const named = (style = base, data = sheet) => {
  const option = figureOption('multi-line-ci', data, style, context, size)
  const series = (Array.isArray(option.series) ? option.series : []) as Array<Record<string, unknown>>
  return { option, series, lines: series.filter((row) => row.name) }
}

const initial = named()
assert.equal(initial.lines.length, 3)
assert.ok(initial.series.some((row) => row.areaStyle && !row.name), 'default chart keeps error bands')
assert.equal(initial.lines[0].symbol, 'circle')

const single = named(applyLinePreset(base, 'single'))
assert.deepEqual(single.lines.map((row) => row.name), ['LD-100'])
assert.equal(single.series.some((row) => row.areaStyle && !row.name), false)

const dual = named({ ...applyLinePreset(base, 'dual'), lineDualAxis: true })
assert.equal(dual.lines.length, 2)
assert.ok(Array.isArray(dual.option.yAxis) && dual.option.yAxis.length >= 2)
assert.equal(dual.lines[1].yAxisIndex, 1)

const dashed = named(applyLinePreset(base, 'dashed'))
assert.equal((dashed.lines[0].lineStyle as { type?: string }).type, 'dashed')
assert.equal(dashed.lines[0].symbol, 'none')

const dotted = named(applyLinePreset(base, 'dotted'))
assert.equal((dotted.lines[0].lineStyle as { type?: string }).type, 'dotted')

const scatter = named(applyLinePreset(base, 'scatter'))
assert.equal((scatter.lines[0].lineStyle as { width?: number }).width, 0)
assert.equal(scatter.lines[0].showSymbol, true)

const smooth = named(applyLinePreset(base, 'smooth'))
assert.equal(smooth.lines[0].smooth, true)

const step = named(applyLinePreset(base, 'step'))
assert.equal(step.lines[0].step, 'middle')

const area = named(applyLinePreset(base, 'area'))
assert.ok(area.lines[0].areaStyle)

const markers = named(applyLinePreset(base, 'markers'))
assert.equal(markers.lines[0].symbol, 'circle')
assert.equal(markers.series.some((row) => row.areaStyle && !row.name), false)

const custom = patchSeriesLineStyle(applyLinePreset(base, 'markers'), 'CF', {
  lineWidth: 3.2,
  lineType: 'dashdot',
  marker: 'diamond',
  markerSize: 11,
  markerFilled: false,
})
const colored = { ...custom, seriesColors: { CF: '#123456' } }
const customNamed = named(colored)
const cf = customNamed.lines.find((row) => row.id === 'CF' || row.name === 'CF')
assert.ok(cf)
assert.equal((cf.lineStyle as { width?: number }).width, 3.2)
assert.deepEqual((cf.lineStyle as { type?: unknown }).type, [8, 4, 2, 4])
assert.equal(cf.symbol, 'diamond')
assert.equal(cf.symbolSize, 11)
assert.equal((cf.itemStyle as { color?: string }).color, '#ffffff')
assert.equal((cf.itemStyle as { borderColor?: string }).borderColor, '#123456')

const grown = addLineSeries(sheet)
assert.equal(lineSeriesKeys(grown).length, 4)
assert.equal(named(base, grown).lines.length, 4)
assert.equal(lineSeriesKeys(removeLineSeries(grown, 'CF')).length, 3)

const python = buildPythonCode('multi-line-ci', sheet, colored, [])
assert.ok(python.includes('series_styles'))
const styleLine = python.split('\n').find((line) => line.startsWith('series_styles = ')) ?? ''
assert.equal(styleLine.includes(':true'), false)
assert.ok(styleLine.includes('"markerFilled":True'))
assert.ok(python.includes('dashdot') || python.includes('-.') || python.includes('"lineType":"dashdot"'))
assert.ok(python.includes('"marker":"diamond"') || python.includes('"marker": "diamond"') || python.includes('diamond'))
assert.ok(python.includes('#123456'))
assert.ok(buildPythonCode('multi-line-ci', sheet, { ...applyLinePreset(base, 'dual'), lineDualAxis: true }, []).includes('ax2 = ax.twinx()'))
assert.ok(buildPythonCode('multi-line-ci', sheet, applyLinePreset(base, 'smooth'), []).includes('PchipInterpolator'))
assert.ok(buildPythonCode('multi-line-ci', sheet, applyLinePreset(base, 'step'), []).includes('host.step'))
assert.ok(buildPythonCode('multi-line-ci', sheet, applyLinePreset(base, 'area'), []).includes('spec.get("area")'))
assert.ok(buildPythonCode('multi-line-ci', sheet, base, []).includes('errorBand'))
console.log('Line style presets, per-series controls, series edits and export checks passed')
