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

import { ADVANCED_IDS, advancedModel } from '../src/charts/advancedCharts'
import { buildSurfacePayload } from '../src/charts/buildOption'
assert.equal(TEMPLATES.length,50)
assert.equal(new Set(TEMPLATES.map(t=>t.id)).size,50)
for(const id of ADVANCED_IDS){
  const sheet=defaultSheet(id),style=defaultStyle(id),model=advancedModel(id,sheet,style)
  assert.ok(model.traces.length>0,id)
  assert.ok(model.traces.every(t=>t.panel<model.panels.length),id)
  const option=applyCartesianAxes(buildOption(id,sheet,style),style)
  assert.ok(Array.isArray(option.series) && option.series.length>0,id)
  if(model.panels.length>1) assert.equal((option.xAxis as unknown[]).length,model.panels.length,id)
  assert.ok(buildPythonCode(id,sheet,style,[]).includes('Exact transformed geometry'),id)
}
assert.equal(buildSurfacePayload(defaultSheet('surface-contour'),defaultStyle('surface-contour'),true).data.length,2)
assert.ok(buildPythonCode('surface-contour',defaultSheet('surface-contour'),defaultStyle('surface-contour'),[]).includes('go.Figure'))
console.log('Advanced template smoke checks passed')

import { SCIENTIFIC_PLOTLY_IDS, scientificPayload } from '../src/charts/scientificPlotly'
for(const id of SCIENTIFIC_PLOTLY_IDS){
  const sheet=defaultSheet(id),style=defaultStyle(id)
  assert.ok(scientificPayload(id,sheet,style).data.length>=2,id)
  assert.ok(buildPythonCode(id,sheet,style,[]).includes('go.Figure'),id)
}
const ternary=advancedModel('ternary-scatter',{columns:['A','B','C'],rows:[['1','0','0'],['0','1','0'],['0','0','1'],['-1','2','1']]},defaultStyle('ternary-scatter'))
assert.deepEqual(ternary.traces.find(t=>t.name==='组成测点')?.points,[[0,0],[1,0],[.5,Math.sqrt(3)/2]])
const pca=advancedModel('pca-biplot',{columns:['ID','A','B'],rows:[['a','1','2'],['b','2','4'],['c','3','6']]},defaultStyle('pca-biplot'))
assert.ok(pca.panels[0].x.includes('100.0%'))
assert.ok(pca.panels[0].y.includes('0.0%'))
console.log('50-template gallery checks passed')

import { correlationTriangleRects, setLayoutViewport } from '../src/charts/layout'
const matrixStyle=defaultStyle('correlation-triangle')
assert.equal(matrixStyle.widthCm/matrixStyle.heightCm,1.2)
const matrixSheet=defaultSheet('correlation-triangle')
for (const [width,height] of [[720,600],[1120,933],[264,220],[360,300],[1600,600],[600,800]]) {
  const [matrix,bar]=correlationTriangleRects(width,height,matrixStyle,matrixSheet.columns)
  assert.ok(Math.abs(matrix[2]*width-matrix[3]*height)<1e-8,'square matrix')
  assert.ok(bar[0]>matrix[0]+matrix[2] && (bar[0]-matrix[0]-matrix[2])*width<100,'adjacent colourbar')
  assert.ok([matrix,bar].every(r=>r[0]>=0&&r[1]>=0&&r[2]>0&&r[3]>0&&r[0]+r[2]<=1&&r[1]+r[3]<=1),'inside canvas')
  setLayoutViewport(width,height,true)
  const option=buildOption('correlation-triangle',matrixSheet,matrixStyle)
  const grids=option.grid as {left:number|string;width:number|string;height:number|string}[]
  assert.equal(grids.length,2)
  assert.ok(Math.abs(Number(grids[0].width)-Number(grids[0].height))<1e-8)
  assert.ok(Math.abs(parseFloat(String(grids[1].left))*width/100-bar[0]*width)<1e-8)
}
setLayoutViewport(1120,640)
console.log('Compact correlation matrix layout checks passed')

import { patchAxisTicks, resolveAxisTicks } from '../src/theme/presets'
import { syncMirroredAxes } from '../src/charts/axes'
let independent={...defaultStyle('multi-line-ci'),spines:{top:true,bottom:true,left:true,right:true}}
const before=resolveAxisTicks(independent,'top')
independent=patchAxisTicks(independent,'bottom',{major:'out',minor:'in',split:2}) as typeof independent
independent=patchAxisTicks(independent,'right',{major:'none',minor:'out',split:5}) as typeof independent
assert.deepEqual(resolveAxisTicks(independent,'top'),before)
assert.deepEqual(resolveAxisTicks(independent,'left'),before)
const separate=applyCartesianAxes(buildOption('multi-line-ci',defaultSheet('multi-line-ci'),independent),independent)
const xa=separate.xAxis as unknown as {position:string;axisTick:{inside:boolean;show:boolean};minorTick?:{length:number;splitNumber:number}}[]
const ya=separate.yAxis as unknown as typeof xa
assert.equal(xa[0].axisTick.inside,false);assert.equal(xa[1].axisTick.inside,true)
assert.equal(ya[0].axisTick.show,true);assert.equal(ya[1].axisTick.show,false)
assert.equal(ya[1].minorTick?.splitNumber,5)
const mockUpdates:unknown[]=[]
syncMirroredAxes({getOption:()=>separate,getModel:()=>({getComponent:()=>({axis:{scale:{getExtent:()=>[10,20],getTicks:()=>[{value:10},{value:15},{value:20}],getInterval:()=>5}}})}),setOption:(o:unknown)=>mockUpdates.push(o)})
assert.ok(mockUpdates.length>0)
assert.ok(buildPythonCode('multi-line-ci',defaultSheet('multi-line-ci'),independent,[]).includes('_edge_ticks(ax,'))
console.log('Independent four-edge tick configuration checks passed')

import { figureAspect, figureRenderSize } from '../src/charts/figureSizing'
import { scientificCamera } from '../src/charts/plotlyLayout'
import { layoutAdvancedModel } from '../src/charts/advancedCharts'
for(const template of TEMPLATES){
  const style=defaultStyle(template.id)
  for(const compact of [false,true]){
    const size=figureRenderSize(style,compact)
    assert.ok(size.width<= (compact?400:1120) && size.height<= (compact?220:600))
    assert.ok(Math.abs(size.width-size.height*figureAspect(style))<2,template.id)
  }
}
for(const id of ADVANCED_IDS){
  const style=defaultStyle(id),sheet=defaultSheet(id),size=figureRenderSize(style)
  const model=layoutAdvancedModel(id,advancedModel(id,sheet,style),style,size.width,size.height,sheet.columns)
  assert.ok(model.panels.every(p=>p.rect[0]>=0&&p.rect[1]>=0&&p.rect[2]>0&&p.rect[3]>0&&p.rect[0]+p.rect[2]<=1.000001&&p.rect[1]+p.rect[3]<=1.000001),id)
}
for(const id of ['spectral-waterfall-3d','surface-observations','surface-3d','surface-contour'] as const){
  const style=defaultStyle(id),sheet=defaultSheet(id)
  const payload=id==='spectral-waterfall-3d'||id==='surface-observations'?scientificPayload(id,sheet,style):buildSurfacePayload(sheet,style,id==='surface-contour')
  const scene=payload.layout.scene as {camera:{eye:{x:number;y:number;z:number};projection:{type:string}}}
  assert.deepEqual(scene.camera,scientificCamera(id))
  assert.ok(Math.hypot(scene.camera.eye.x,scene.camera.eye.y,scene.camera.eye.z)<2)
  assert.equal(scene.camera.projection.type,'orthographic')
}
console.log('All 50 paper aspect ratios, advanced panel bounds, and four 3D cameras checked')

import { fitFigureWidth } from '../src/charts/figureSizing'
for(const template of TEMPLATES){
 const style=defaultStyle(template.id), ratio=figureAspect(style)
 for(const viewport of [{width:1000,height:720},{width:620,height:650},{width:1600,height:850},{width:340,height:500}]){
  const width=fitFigureWidth(style,viewport)
  assert.ok(width<=viewport.width && width/ratio<=viewport.height+1e-8,template.id)
  assert.ok(viewport.width-width<1.000001 || viewport.height-width/ratio<1/ratio+1e-8,template.id)
 }
}
console.log('Workbench fit checks passed for every template and four viewport sizes')

import { applyElementStyles } from '../src/charts/elementStyles'
import { editTitle, titleLines, moveTextAnchor } from '../src/charts/titleLayout'
import { isPlotlyTemplate } from '../src/theme/presets'
import { isScientificPlotly } from '../src/charts/scientificPlotly'
for(const template of TEMPLATES){
 const id=template.id,sheet=defaultSheet(id),style={...editTitle(defaultStyle(id),'科研图'),titleOrient:'vertical' as const,titlePosition:{leftPct:12,topPct:18}}
 assert.equal(titleLines(style.title,style),'科\n研\n图')
 if(isPlotlyTemplate(id)){
  const payload=isScientificPlotly(id)?scientificPayload(id,sheet,style):buildSurfacePayload(sheet,style,id==='surface-contour')
  const title=payload.layout.title as {text:string;x:number;y:number}
  assert.ok(title.text.includes('科<br>研<br>图'),id);assert.equal(title.x,.12);assert.ok(Math.abs(title.y-.82)<1e-12)
 }else{
  const option=applyElementStyles({title:{text:'old'}},style)
  const title=option.title as {text:string;left:string;top:string}
  assert.equal(title.text,'科\n研\n图',id);assert.equal(title.left,'12%');assert.equal(title.top,'18%')
 }
}
assert.deepEqual(moveTextAnchor(98,98,100,200,500,500),{leftPct:78,topPct:58})
console.log('Shared title orientation and position checks across all 50 templates passed')

import { newObject, normalizeObjects, objectGeometry, objectMarkup, objectPosition, objectLines, reorderObject, updateObject, objectsSvg } from '../src/charts/canvasObjects'
import { matplotlibObjectCode, plotlyObjectCode } from '../src/export/canvasObjectPython'
const annotationObjects=[newObject('text','t','Arial'),newObject('arrow','a','Arial'),newObject('rect','r','Arial'),newObject('ellipse','e','Arial')]
assert.equal(normalizeObjects([...annotationObjects,annotationObjects[0]]).length,4)
assert.deepEqual(reorderObject(annotationObjects,'a',1).map(o=>o.id),['t','r','a','e'])
assert.deepEqual(objectPosition(annotationObjects[0],20,10,200,100),{x:60,y:55})
const changed=updateObject(annotationObjects,'t',{text:'<A>&',vertical:true,rotation:45})
assert.deepEqual(objectLines(changed[0]),['<','A','>','&'])
assert.ok(objectMarkup(changed[0],720,600).includes('&lt;'))
assert.equal(objectMarkup({...annotationObjects[0],visible:false},720,600),'')
for(const t of TEMPLATES){const style={...defaultStyle(t.id),canvasObjects:changed};const svg=objectsSvg(style);assert.ok(svg.includes('<ellipse')&&svg.includes('<polygon')&&svg.includes('<rect')&&svg.includes('<text'));assert.ok(matplotlibObjectCode(style).includes('fig.add_artist'));assert.ok(plotlyObjectCode(style).includes('fig.add_layout_image'));assert.ok(Number.isFinite(objectGeometry(annotationObjects[1],720,600).ax))}
console.log('Free paper-object geometry, visibility, ordering and export configuration checks passed')

import { cartesianAxisTitles,plotlyAxisTitles,stripCartesianAxisTitles,stripPlotlyAxisTitles,axisTitlePatch,resetAxisTitle } from '../src/charts/axisTitles'
import { figureAxisTitles } from '../src/charts/figureContent'
const axisSize={width:720,height:600}
const axisStyle=defaultStyle('spectral-waterfall-3d')
const waterfall=scientificPayload('spectral-waterfall-3d',defaultSheet('spectral-waterfall-3d'),axisStyle)
const waterfallTitles=plotlyAxisTitles(waterfall,axisStyle,axisSize)
assert.equal(waterfallTitles.length,3)
assert.deepEqual(waterfallTitles.map(o=>o.text),[axisStyle.xlabel,axisStyle.ylabel,axisStyle.y2label])
const changedAxis=axisTitlePatch(axisStyle,waterfallTitles[1].id,{x:42,y:21,text:'阶段名称',vertical:true})
const changedTitles=plotlyAxisTitles(waterfall,changedAxis,axisSize)
assert.equal(changedTitles[1].x,42);assert.equal(changedTitles[1].text,'阶段名称')
assert.deepEqual(changedTitles[0],waterfallTitles[0]);assert.deepEqual(changedTitles[2],waterfallTitles[2])
assert.deepEqual(plotlyAxisTitles(waterfall,resetAxisTitle(changedAxis,waterfallTitles[1].id),axisSize),waterfallTitles)
const stripped=stripPlotlyAxisTitles(waterfall).layout as {scene:{xaxis:{title:{text:string}},yaxis:{title:{text:string}},zaxis:{title:{text:string}}}}
assert.equal(stripped.scene.xaxis.title.text,'');assert.equal(stripped.scene.yaxis.title.text,'');assert.equal(stripped.scene.zaxis.title.text,'')
const composite={grid:[{left:60,top:30,width:240,height:400},{left:380,top:30,width:240,height:400}],xAxis:[{name:'X1',gridIndex:0},{name:'X2',gridIndex:1}],yAxis:[{name:'Y1',gridIndex:0},{name:'Y2',gridIndex:1},{name:'右轴',position:'right',gridIndex:0}]}
const compositeTitles=cartesianAxisTitles(composite,axisStyle,axisSize)
assert.equal(compositeTitles.length,5);assert.equal(new Set(compositeTitles.map(o=>o.id)).size,5)
assert.ok(stripCartesianAxisTitles(composite).yAxis.every(a=>a.name===''))
for(const template of TEMPLATES){
 if(['e-critic-heatmap','stage-mean-decay','critic-weights','mc-winrate'].includes(template.id))continue
 const titles=figureAxisTitles(template.id,defaultSheet(template.id),defaultStyle(template.id),{stages:[]})
 assert.equal(new Set(titles.map(o=>o.id)).size,titles.length,template.id)
 assert.ok(titles.every(o=>Number.isFinite(o.x)&&Number.isFinite(o.y)&&o.x>=0&&o.x<=100&&o.y>=0&&o.y<=100),template.id)
}
console.log('Independent axis title extraction, native title suppression and per-axis editing checks passed')
