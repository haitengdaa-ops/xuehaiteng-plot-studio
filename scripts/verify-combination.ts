import assert from 'node:assert/strict'
import { buildOption } from '../src/charts/buildOption'
import { applyCartesianAxes } from '../src/charts/axes'
import { defaultSheet, TEMPLATES } from '../src/data/templates'
import { defaultStyle, isDualAxisTemplate } from '../src/theme/presets'
import { buildPythonCode } from '../src/export/pythonCode'
import type { TemplateId } from '../src/types'

const ids: TemplateId[] = ["bar-line-dual","stacked-bar-total","stacked-area","observed-model","parity-plot","pareto"]
for (const id of ids) {
  const sheet = defaultSheet(id)
  const style = defaultStyle(id)
  const option = applyCartesianAxes(buildOption(id,sheet,style), style, isDualAxisTemplate(id))
  assert.ok(TEMPLATES.some(t=>t.id===id))
  assert.ok(Array.isArray(option.series) && option.series.length >= 2, id)
  if (isDualAxisTemplate(id)) assert.ok(Array.isArray(option.yAxis) && option.yAxis.length === 2)
  assert.ok(buildPythonCode(id,sheet,style,[]).includes('def numeric(column):'))
}
const style = defaultStyle('pareto')
const option = buildOption('pareto',{columns:['因素','贡献'],rows:[['B','2'],['A','8'],['无效','-1']]},style)
const series = option.series as unknown as {data: number[]}[]
assert.deepEqual(series[0].data,[8,2])
assert.deepEqual(series[1].data,[80,100])
const totals = buildOption('stacked-bar-total',{columns:['X','A','B'],rows:[['a','2','3'],['b','4','']]},defaultStyle('stacked-bar-total')).series as unknown as {data: unknown[]}[]
assert.deepEqual(totals[2].data,[5,null])
console.log('Combination template smoke checks passed')
