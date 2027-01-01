import assert from 'node:assert/strict'
import { PALETTES,figureColors,normalizeCustomPalette,applyBuiltinPalette,applyCustomPalette } from '../src/theme/palettes'
import { defaultStyle,normalizeStyle } from '../src/theme/presets'
import { buildOption } from '../src/charts/buildOption'
import { scientificPayload } from '../src/charts/scientificPlotly'
import { defaultSheet } from '../src/data/templates'
import { buildPythonCode } from '../src/export/pythonCode'
const base=defaultStyle('spectral-waterfall-3d')
const colors=['#123456','#abcdef','#eeeeee','#444444']
const customized=applyCustomPalette({...base,seriesColors:{S2:'#ff0000'}},{id:'test',name:'test',colors})
assert.deepEqual(figureColors(normalizeStyle(customized)),colors)
assert.deepEqual(figureColors(JSON.parse(JSON.stringify(customized))),colors)
const restored=applyBuiltinPalette(customized,'science')
assert.equal(restored.customPalette,undefined)
assert.equal(restored.seriesColors?.S2,'#ff0000')
for(const p of PALETTES)assert.deepEqual(figureColors(applyBuiltinPalette(customized,p.id)),p.colors)
assert.equal(normalizeCustomPalette({id:'bad',colors:['#123456','invalid']}),undefined)
const payload=scientificPayload('spectral-waterfall-3d',defaultSheet('spectral-waterfall-3d'),customized)
assert.equal((payload.data[0].line as {color:string}).color,colors[0])
assert.equal((payload.data[1].line as {color:string}).color,'#ff0000')
assert.ok(buildPythonCode('spectral-waterfall-3d',defaultSheet('spectral-waterfall-3d'),customized,[]).includes(colors[0]))
assert.ok(JSON.stringify(buildOption('multi-line-ci',defaultSheet('multi-line-ci'),customized)).includes(colors[0]))
assert.ok(buildPythonCode('grouped-bar-error',defaultSheet('grouped-bar-error'),customized,[]).includes(colors[0]))
assert.ok(buildPythonCode('multi-line-ci',defaultSheet('multi-line-ci'),customized,[]).includes(colors[0]))
assert.ok(buildPythonCode('dual-axis',defaultSheet('dual-axis'),customized,[]).includes(colors[0]))
assert.ok(buildPythonCode('surface-3d',defaultSheet('surface-3d'),{...customized,continuousColormap:'RdBu'},[]).includes('#053061'))
assert.ok(buildPythonCode('surface-3d',defaultSheet('surface-3d'),{...customized,continuousColormap:'PuOr'},[]).includes('#7F3B08'))
console.log('Palette selection, persistence, overrides and renderer payload tests passed')
