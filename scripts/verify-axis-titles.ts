import assert from 'node:assert/strict'
import { TEMPLATES, defaultSheet } from '../src/data/templates'
import { PAPER_STAGES, PRESET_WINRATE } from '../src/data/paper'
import { evaluatePaper } from '../src/engine/evaluate'
import { defaultStyle, isPlotlyTemplate } from '../src/theme/presets'
import { figureAxisTitles, figureOption, figurePlotly } from '../src/charts/figureContent'
import { axisTitlePatch, resetAxisTitle, stripCartesianAxisTitles, stripPlotlyAxisTitles, withAxisObjects } from '../src/charts/axisTitles'
import { objectsSvg } from '../src/charts/canvasObjects'
import { figureRenderSize } from '../src/charts/figureSizing'
import { buildPythonCode } from '../src/export/pythonCode'
import type { FigureStyle } from '../src/types'

const context={evaluation:evaluatePaper(PAPER_STAGES),stages:PAPER_STAGES,winrate:PRESET_WINRATE,sampleCount:20000}
assert.equal(TEMPLATES.length,50)
const array=(v:unknown)=>v==null?[]:Array.isArray(v)?v:[v]
let named=0,axisless=0,checks=0
for(const t of TEMPLATES){
  const id=t.id,style=defaultStyle(id),sheet=defaultSheet(id),size=figureRenderSize(style)
  const titles=figureAxisTitles(id,sheet,style,context,size)
  assert.equal(new Set(titles.map(o=>o.id)).size,titles.length,id)
  if(!titles.length){axisless++;console.log(id,'no named Cartesian/scene axes');continue}
  named+=titles.length
  for(const title of titles){
    assert.ok(Number.isFinite(title.x)&&Number.isFinite(title.y)&&title.x>=0&&title.x<=100&&title.y>=0&&title.y<=100,id)
    const changed:FigureStyle=axisTitlePatch(style,title.id,{x:41,y:23,text:'独立轴名',vertical:true,rotation:15,fontSize:19})
    const updated=figureAxisTitles(id,sheet,changed,context,size)
    const actual=updated.find(o=>o.id===title.id)!
    assert.equal(actual.x,41,id);assert.equal(actual.y,23,id);assert.equal(actual.text,'独立轴名',id)
    assert.equal(actual.vertical,true,id);assert.equal(actual.rotation,15,id);assert.equal(actual.fontSize,19,id)
    assert.deepEqual(updated.filter(o=>o.id!==title.id),titles.filter(o=>o.id!==title.id),id)
    assert.deepEqual(figureAxisTitles(id,sheet,resetAxisTitle(changed,title.id),context,size),titles,id)
    const hidden=figureAxisTitles(id,sheet,axisTitlePatch(style,title.id,{visible:false}),context,size)
    assert.equal(hidden.find(o=>o.id===title.id)?.visible,false,id)
    assert.ok(objectsSvg(withAxisObjects(changed,updated)).includes('translate('),id)
    checks++
  }
  if(isPlotlyTemplate(id)){
    const before=figurePlotly(id,sheet,style),after=stripPlotlyAxisTitles(before)
    assert.equal(after.data.length,before.data.length,id)
    const layout=after.layout as unknown as Record<string,any>
    for(const [key,axis] of Object.entries(layout)){
      if(/^scene\d*$/.test(key))for(const dim of ['xaxis','yaxis','zaxis'])if(axis[dim])assert.equal(axis[dim].title.text,'',id)
      if(/^[xy]axis\d*$/.test(key))assert.equal(axis.title.text,'',id)
    }
  }else{
    const before=figureOption(id,sheet,style,context,size),after=stripCartesianAxisTitles(before)
    for(const dim of ['xAxis','yAxis'] as const){
      const a=array(before[dim]),b=array(after[dim])
      assert.equal(a.length,b.length,id)
      for(let i=0;i<a.length;i++){assert.equal(b[i].name,'',id);const {name:oldName,...oldRest}=a[i];const {name:newName,...newRest}=b[i];assert.deepEqual(newRest,oldRest,id)}
    }
    assert.equal(after.series,before.series,id)
  }
  const example=axisTitlePatch(style,titles[0].id,{text:'独立轴名',x:41,y:23})
  const code=buildPythonCode(id,sheet,example,PAPER_STAGES,context)
  assert.ok(code.includes('独立轴名'),id+' Python title')
  console.log(id,titles.map(o=>o.name+'='+o.text).join(' | '))
}
const waterfall=defaultStyle('spectral-waterfall-3d')
assert.deepEqual(figureAxisTitles('spectral-waterfall-3d',defaultSheet('spectral-waterfall-3d'),waterfall,context).map(o=>o.text),['波数','阶段','强度'])
console.log('Axis title checks:',{templates:TEMPLATES.length,namedAxes:named,axislessTemplates:axisless,independentEditCases:checks})
