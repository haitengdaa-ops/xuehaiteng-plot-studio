import type { FigureStyle, TemplateId } from '../types'
import { figureRenderSize } from './figureSizing'
import { elementStyle, targetFontSize } from './elementStyles'
import { titleAnchor, titleContent, titleLines, titleOrient, escapePlotlyText } from './titleLayout'
import { resolvedLegendOrient } from './layout'

export function scientificCamera(id: TemplateId) {
  // A closer, orthographic camera reduces unused space and avoids exaggerated
  // perspective. Keep the same camera for initial view and reset.
  const eye=id==='spectral-waterfall-3d' ? {x:1.08,y:1.20,z:.86} : {x:1.13,y:1.12,z:.91}
  return {eye,center:{x:0,y:0,z:0},up:{x:0,y:0,z:1},projection:{type:'orthographic'}}
}
export function scientificSceneGeometry(id: TemplateId) {
  return {aspectmode:'manual',aspectratio:id==='spectral-waterfall-3d'
    ? {x:1.15,y:1,z:.86} : {x:1.08,y:1,z:.88},camera:scientificCamera(id)}
}
export function scientificLayout(style: FigureStyle, threeD: boolean, colorbar: boolean, hasLegend: boolean) {
  const font=Math.max(8,style.fontSize)
  const title=style.showTitle!==false && !!(titleContent(style)||style.subtitle)
  const anchor=titleAnchor(style)
  const own=elementStyle(style,'title')
  const titleSize=targetFontSize(style,'title',style.titleSize)
  let main=escapePlotlyText(titleLines(titleContent(style),style))
  if(own.fontWeight==='bold') main='<b>'+main+'</b>'
  if(own.fontStyle==='italic') main='<i>'+main+'</i>'
  const subtitle=escapePlotlyText(titleLines(style.subtitle||'',style))
  const legend=hasLegend&&style.showLegend
  const rightLegend=legend&&style.legendPosition==='right'
  const topLegend=legend&&(style.legendPosition==='top'||style.legendPosition==='outside')
  const insideLegend=legend&&['inside','topRight','topLeft'].includes(style.legendPosition)
  const bottomLegend=legend&&!rightLegend&&!topLegend&&!insideLegend
  const top=title&&!anchor?Math.max(32,titleSize+16)+(style.subtitle?font+6:0):10
  const {width,height}=figureRenderSize(style)
  // 3D labels are rendered within the scene; don't reserve 2D axis margins.
  // Reserve a separate narrow strip for the continuous colour scale.
  const left=(threeD?Math.max(8,font*.65):font*2.6+15)+(title&&titleOrient(style)==='vertical'&&!style.titlePosition?titleSize+10:0)
  const right=(colorbar?Math.max(48,font*3.4+20):threeD?12:16)+(rightLegend?font*6+18:0)
  const bottom=(threeD?Math.max(12,font):font*2.6+12)+(bottomLegend?font*2+14:0)
  return {
    title:{text:title?(main+(subtitle?'<br><sup>'+subtitle+'</sup>':'')):'',xref:'container',yref:'container',x:anchor?anchor.leftPct/100:.5,xanchor:anchor?'left':'center',y:anchor?1-anchor.topPct/100:.99,yanchor:'top',font:{family:own.fontFamily||style.fontFamily,size:titleSize,color:own.color||'#1A1A1A'},automargin:!anchor},
    paper_bgcolor:'#fff',plot_bgcolor:'#fff',font:{family:style.fontFamily,size:style.fontSize},
    autosize:true,showlegend:legend,
    margin:{l:Math.round(Math.min(left,width*.26)),r:Math.round(Math.min(right,width*.32)),t:Math.round(Math.min(top+(topLegend?font*2+12:0),height*.30)),b:Math.round(Math.min(bottom,height*.28)),pad:0},
    legend:{...(style.legendDrag?{xref:'container',yref:'container',x:style.legendDrag.leftPct/100,y:1-style.legendDrag.topPct/100,xanchor:'left',yanchor:'top'}:rightLegend?{x:1.02+(colorbar ? .12 : 0),y:.5,yanchor:'middle'}:
      topLegend?{x:.5,xanchor:'center',y:1.01,yanchor:'bottom'}:
      insideLegend?{x:style.legendPosition==='topLeft'?0:1,xanchor:style.legendPosition==='topLeft'?'left':'right',y:1,yanchor:'top'}:
      {x:.5,xanchor:'center',y:-.035,yanchor:'top'}),orientation:resolvedLegendOrient(style)==='vertical'?'v':'h',font:{family:elementStyle(style,'legend').fontFamily||style.fontFamily,size:targetFontSize(style,'legend',style.fontSize),color:elementStyle(style,'legend').color||'#1A1A1A'},borderwidth:style.legendBox?1:0,bordercolor:'#333333',bgcolor:style.legendBox?'#ffffff':'rgba(0,0,0,0)'},
  }
}
export function scientificColorbar(style: FigureStyle) {
  return {title:{text:style.y2label,font:{family:style.fontFamily,size:style.fontSize}},tickfont:{family:style.fontFamily,size:style.fontSize},
    x:1.015,xanchor:'left',y:.5,yanchor:'middle',len:.76,thickness:Math.max(9,Math.min(15,style.fontSize)),outlinewidth:.5}
}
