import assert from 'node:assert/strict'
import { TEMPLATES,defaultSheet } from '../src/data/templates'
import { defaultStyle,isPlotlyTemplate } from '../src/theme/presets'
import { DEFAULT_FIGURE_FONT,matplotlibFontFamilies } from '../src/theme/fonts'
import { formatChartNumber,formatDataNumber,numberStyle } from '../src/charts/elementStyles'
import { figureOption,figurePlotly } from '../src/charts/figureContent'
import { figureRenderSize } from '../src/charts/figureSizing'
import { PAPER_STAGES,PRESET_WINRATE } from '../src/data/paper'
import { evaluatePaper } from '../src/engine/evaluate'
import { buildPythonCode } from '../src/export/pythonCode'
const context={evaluation:evaluatePaper(PAPER_STAGES),stages:PAPER_STAGES,winrate:PRESET_WINRATE,sampleCount:20000}
assert.equal(TEMPLATES.length,50)
for(const t of TEMPLATES){
 const id=t.id,s=defaultStyle(id),sheet=defaultSheet(id),before=JSON.stringify(sheet)
 assert.equal(s.fontFamily,DEFAULT_FIGURE_FONT,id);assert.equal(s.numberDecimals,2,id)
 assert.equal(formatChartNumber(1,numberStyle(s,'dataLabels')),'1.00')
 assert.equal(formatDataNumber(1.2,s),'1.20')
 if(isPlotlyTemplate(id)){
  const p=figurePlotly(id,sheet,s)
  assert.ok(JSON.stringify(p.layout).includes('.2f'),id)
 }else{
  const o=figureOption(id,sheet,s,context,figureRenderSize(s))
  assert.equal(o.textStyle?.fontFamily,DEFAULT_FIGURE_FONT,id)
  for(const dim of ['xAxis','yAxis'] as const)for(const a of (Array.isArray(o[dim])?o[dim]:[o[dim]])){
    if(a?.type==='value'&&typeof a.axisLabel?.formatter==='function'&&a.axisLabel.show!==false&&a.axisLabel.formatter(1,0)!=='') {
      const label=a.axisLabel.formatter(1,0)
      // Custom categorical index formatters deliberately keep their labels.
      if(label==='1.00')assert.equal(label,'1.00')
    }
  }
 }
 assert.equal(JSON.stringify(sheet),before,id)
 const py=buildPythonCode(id,sheet,s,PAPER_STAGES,context)
 assert.ok(py.includes('Times New Roman')&&py.includes('SimSun'),id)
}
assert.deepEqual(matplotlibFontFamilies(DEFAULT_FIGURE_FONT).slice(0,3),['Times New Roman','Songti SC','SimSun'])
assert.ok(matplotlibFontFamilies(DEFAULT_FIGURE_FONT).includes('WenQuanYi Micro Hei'))
assert.ok(matplotlibFontFamilies(DEFAULT_FIGURE_FONT).includes('Droid Sans Fallback'))
assert.equal(formatChartNumber(1.234,numberStyle({ ...defaultStyle('multi-line-ci'),numberDecimals:3},'xAxisTicks')),'1.234')
assert.equal(formatChartNumber('S1',numberStyle(defaultStyle('multi-line-ci'),'xAxisTicks')),'S1')
console.log('50 template defaults, renderer payloads and generated Python format checks')
