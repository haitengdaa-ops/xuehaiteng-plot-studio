import type { FigureStyle, TemplateId } from '../types'
import { figureRenderSize } from './figureSizing'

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
  const title=style.showTitle!==false && !!(style.title||style.subtitle)
  const legend=hasLegend&&style.showLegend
  const rightLegend=legend&&style.legendPosition==='right'
  const topLegend=legend&&(style.legendPosition==='top'||style.legendPosition==='outside')
  const insideLegend=legend&&['inside','topRight','topLeft'].includes(style.legendPosition)
  const bottomLegend=legend&&!rightLegend&&!topLegend&&!insideLegend
  const top=title?Math.max(32,style.titleSize+16)+(style.subtitle?font+6:0):10
  const {width,height}=figureRenderSize(style)
  // 3D labels are rendered within the scene; don't reserve 2D axis margins.
  // Reserve a separate narrow strip for the continuous colour scale.
  const left=threeD?Math.max(8,font*.65):font*2.6+15
  const right=(colorbar?Math.max(48,font*3.4+20):threeD?12:16)+(rightLegend?font*6+18:0)
  const bottom=(threeD?Math.max(12,font):font*2.6+12)+(bottomLegend?font*2+14:0)
  return {
    title:{text:title?(style.subtitle?style.title+'<br><sup>'+style.subtitle+'</sup>':style.title):'',x:.5,xanchor:'center',y:.99,yanchor:'top',font:{family:style.fontFamily,size:style.titleSize}},
    paper_bgcolor:'#fff',plot_bgcolor:'#fff',font:{family:style.fontFamily,size:style.fontSize},
    autosize:true,showlegend:legend,
    margin:{l:Math.round(Math.min(left,width*.26)),r:Math.round(Math.min(right,width*.32)),t:Math.round(Math.min(top+(topLegend?font*2+12:0),height*.30)),b:Math.round(Math.min(bottom,height*.28)),pad:0},
    legend:rightLegend?{orientation:'v',x:1.02+(colorbar ? .12 : 0),y:.5,yanchor:'middle'}:
      topLegend?{orientation:'h',x:.5,xanchor:'center',y:1.01,yanchor:'bottom'}:
      insideLegend?{orientation:'v',x:style.legendPosition==='topLeft'?0:1,xanchor:style.legendPosition==='topLeft'?'left':'right',y:1,yanchor:'top'}:
      {orientation:'h',x:.5,xanchor:'center',y:-.035,yanchor:'top'},
  }
}
export function scientificColorbar(style: FigureStyle) {
  return {title:{text:style.y2label,font:{family:style.fontFamily,size:style.fontSize}},tickfont:{family:style.fontFamily,size:style.fontSize},
    x:1.015,xanchor:'left',y:.5,yanchor:'middle',len:.76,thickness:Math.max(9,Math.min(15,style.fontSize)),outlinewidth:.5}
}
