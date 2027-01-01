import assert from 'node:assert/strict'
import { PALETTES,figureColors,rawFigureColors,seriesPalette,whiteContrast,AUTO_SERIES_CONTRAST,plotlyColorscale,normalizeCustomPalette,applyBuiltinPalette,applyCustomPalette } from '../src/theme/palettes'
import { defaultStyle,normalizeStyle } from '../src/theme/presets'
import { buildOption } from '../src/charts/buildOption'
import { advancedModel } from '../src/charts/advancedCharts'
import { scientificPayload } from '../src/charts/scientificPlotly'
import { defaultSheet } from '../src/data/templates'
import { buildPythonCode } from '../src/export/pythonCode'
const base=defaultStyle('spectral-waterfall-3d')
const colors=['#123456','#abcdef','#eeeeee','#444444']
const customized=applyCustomPalette({...base,seriesColors:{S2:'#ff0000'}},{id:'test',name:'test',colors})
assert.deepEqual(rawFigureColors(normalizeStyle(customized)),colors)
assert.deepEqual(rawFigureColors(JSON.parse(JSON.stringify(customized))),colors)
const restored=applyBuiltinPalette(customized,'science')
assert.equal(restored.customPalette,undefined)
assert.equal(restored.seriesColors?.S2,'#ff0000')
for(const p of PALETTES)assert.deepEqual(figureColors(applyBuiltinPalette(customized,p.id)),seriesPalette(p.colors,p.kind==='sequential'))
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

const ternary=defaultStyle('ternary-scatter'),ternarySheet=defaultSheet('ternary-scatter')
const original=advancedModel('ternary-scatter',ternarySheet,ternary)
for(const p of PALETTES){
  const style=applyBuiltinPalette(ternary,p.id)
  const actual=advancedModel('ternary-scatter',ternarySheet,style)
  assert.ok(figureColors(style).every(c=>whiteContrast(c)>=AUTO_SERIES_CONTRAST),p.id)
  assert.equal(actual.traces.find(t=>t.name==='组成边界')?.color,'#343A40',p.id)
  assert.equal(actual.traces.find(t=>t.name==='20% 组成网格')?.color,'#9AA4AE',p.id)
  const data=actual.traces.find(t=>t.name==='组成测点')!
  assert.ok(whiteContrast(data.color)>=AUTO_SERIES_CONTRAST,p.id)
  assert.deepEqual(data.points,original.traces.find(t=>t.name==='组成测点')?.points,p.id)
  const code=buildPythonCode('ternary-scatter',ternarySheet,style,[])
  assert.ok(code.includes('#343A40')&&code.includes(data.color),p.id)
}
assert.equal(plotlyColorscale('YlGnBu')[0][1],'#FFFFD9')
assert.equal(plotlyColorscale('YlGnBu').slice(-1)[0][1],'#0C2C84')
const light=applyCustomPalette(ternary,{id:'light',name:'light',colors:['#ffffff','#ffffd9']})
assert.ok(figureColors(light).every(c=>whiteContrast(c)>=AUTO_SERIES_CONTRAST))
assert.deepEqual(rawFigureColors(light),['#ffffff','#ffffd9'])
assert.equal(advancedModel('ternary-scatter',ternarySheet,{...light,seriesColors:{'组成测点':'#ffffd9'}}).traces.find(t=>t.name==='组成测点')?.color,'#ffffd9')
console.log('White-paper series contrast, independent ternary structure and unchanged continuous endpoints passed')
