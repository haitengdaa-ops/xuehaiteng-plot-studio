import { formatPlotlyNumbers } from './numberPresentation'
import type { FigureStyle, Sheet, TemplateId } from '../types'
import { parseNumber } from '../engine/stats'
import { plotlyColorscale } from '../theme/palettes'
import { scientificLayout, scientificSceneGeometry, scientificColorbar } from './plotlyLayout'
import { linePaint, resolvedChartOptions, resolveSeriesChartStyle } from './chartStyles'
import { plotlyDash } from './lineStyles'
export const SCIENTIFIC_PLOTLY_IDS = ["spectral-waterfall-3d","contour-observations","surface-observations"] as const
type Id=typeof SCIENTIFIC_PLOTLY_IDS[number]
export function isScientificPlotly(id:TemplateId):id is Id{return (SCIENTIFIC_PLOTLY_IDS as readonly string[]).includes(id)}
export function scientificPayload(id:Id,sheet:Sheet,style:FigureStyle){
  const data:Record<string,unknown>[]=[]
  const layout:Record<string,unknown>=scientificLayout(style,id!=='contour-observations',id!=='spectral-waterfall-3d',true)
  const axis=(text:string)=>({title:{text},showgrid:style.showGrid,zeroline:false})
  const label=(key:string)=>style.seriesLabels?.[key]??key
  const value=(r:string[],i:number)=>parseNumber(r[i]??'')
  const opacity=style.seriesOpacity/100
  const cmap=plotlyColorscale(style.continuousColormap)
  let note=''
  if(id==='spectral-waterfall-3d'){
    const groups=new Map<string,{x:number,y:number}[]>()
    for(const r of sheet.rows){const x=value(r,1),y=value(r,2),key=r[0]?.trim();if(key&&x!==null&&y!==null){const a=groups.get(key)??[];a.push({x,y});groups.set(key,a)}}
    const names=[...groups.keys()]
    names.forEach((key,i)=>{if(style.hiddenSeries?.includes(key))return;const a=groups.get(key)!.slice().sort((a,b)=>a.x-b.x);const spec=resolveSeriesChartStyle(style,key,i);const mode=spec.showLine===false?'markers':(style.seriesChartStyles?.[key]?.marker||style.chartPreset==='markers')?'lines+markers':'lines';data.push({type:'scatter3d',mode,name:label(key),x:a.map(p=>p.x),y:a.map(()=>i),z:a.map(p=>p.y),line:{color:spec.color,width:linePaint(style,key,i).hidden?0:((spec.lineWidth??style.lineWidth)+1)*(linePaint(style,key,i).lineType==='double'?1.8:1),dash:plotlyDash(linePaint(style,key,i).lineType)},marker:{symbol:spec.marker==='rect'?'square':spec.marker==='diamond'?'diamond':spec.marker==='triangle'?'diamond':'circle',size:spec.markerSize??style.symbolSize,color:spec.markerFilled===false?'#ffffff':spec.color,line:{color:spec.color,width:spec.markerFilled===false?2:0}},opacity:spec.opacity??opacity})})
    layout.scene={xaxis:axis(style.xlabel),yaxis:{...axis(style.ylabel),tickvals:names.map((_,i)=>i),ticktext:names},zaxis:axis(style.y2label),...scientificSceneGeometry(id)}
  }else{
    const pts=sheet.rows.flatMap(r=>{const x=value(r,0),y=value(r,1),z=value(r,2),obs=value(r,3);return x!==null&&y!==null?[{x,y,z,obs}]:[]})
    const xs=[...new Set(pts.map(r=>r.x))].sort((a,b)=>a-b),ys=[...new Set(pts.map(r=>r.y))].sort((a,b)=>a-b)
    const cell=new Map<string,number|null>();let duplicate=false
    for(const r of pts){const key=JSON.stringify([r.x,r.y]);if(cell.has(key)&&r.z!==null&&cell.get(key)!==null&&cell.get(key)!==r.z)duplicate=true;else if(r.z!==null||!cell.has(key))cell.set(key,r.z)}
    const z=ys.map(y=>xs.map(x=>cell.get(JSON.stringify([x,y]))??null))
    const obs=pts.filter(r=>r.obs!==null)
    if(duplicate||xs.length<2||ys.length<2||!z.some(r=>r.some(x=>x!==null)))note='需要至少 2×2 模型网格，且同坐标不能有冲突模型值。'
    else if(id==='contour-observations'){
      const contour=resolvedChartOptions(style)
      if(!style.hiddenSeries?.includes('模型等高线')){const spec=resolveSeriesChartStyle(style,'模型等高线',0);const paint=linePaint(style,'模型等高线',0);data.push({type:'contour',name:label('模型等高线'),x:xs,y:ys,z,colorscale:cmap,connectgaps:false,contours:{coloring:contour.contourLines?'heatmap':'fill',showlines:contour.contourLines&&!paint.hidden,showlabels:contour.contourLabels},line:{color:spec.color,width:(paint.width||1)*(paint.lineType==='double'?1.8:1),dash:plotlyDash(paint.lineType)},opacity:spec.opacity,colorbar:scientificColorbar(style)})}
      if(!style.hiddenSeries?.includes('实验测点')){const spec=resolveSeriesChartStyle(style,'实验测点',1);data.push({type:'scatter',mode:'markers',name:label('实验测点'),x:obs.map(r=>r.x),y:obs.map(r=>r.y),customdata:obs.map(r=>r.obs),hovertemplate:'X=%{x}<br>Y=%{y}<br>实验=%{customdata}<extra></extra>',marker:{symbol:spec.marker==='rect'?'square':spec.marker==='diamond'?'diamond':spec.marker==='triangle'?'triangle-up':'circle',color:spec.markerFilled===false?'#ffffff':spec.color,size:spec.markerSize??style.symbolSize,line:{color:spec.color,width:spec.markerFilled===false||spec.edge?1.4:1}},opacity:spec.opacity??opacity})}
      layout.xaxis=axis(style.xlabel);layout.yaxis=axis(style.ylabel)
    }else{
      const contour=resolvedChartOptions(style)
      if(!style.hiddenSeries?.includes('模型曲面')){const spec=resolveSeriesChartStyle(style,'模型曲面',0);const paint=linePaint(style,'模型曲面',0);data.push({type:'surface',name:label('模型曲面'),x:xs,y:ys,z,colorscale:cmap,connectgaps:false,opacity:Math.min(.8,spec.opacity??opacity),contours:{z:{show:contour.contourLines&&!paint.hidden,usecolormap:!style.seriesChartStyles?.['模型曲面']?.color,color:spec.color,width:(paint.width||1)*(paint.lineType==='double'?1.8:1)}},colorbar:scientificColorbar(style)})}
      if(!style.hiddenSeries?.includes('实验测点')){const spec=resolveSeriesChartStyle(style,'实验测点',1);data.push({type:'scatter3d',mode:'markers',name:label('实验测点'),x:obs.map(r=>r.x),y:obs.map(r=>r.y),z:obs.map(r=>r.obs),marker:{color:spec.markerFilled===false?'#ffffff':spec.color,size:(spec.markerSize??style.symbolSize)*.6,line:{color:spec.color,width:1}},opacity:spec.opacity??opacity})}
      layout.scene={xaxis:axis(style.xlabel),yaxis:axis(style.ylabel),zaxis:axis(style.y2label),...scientificSceneGeometry(id)}
    }
  }
  if(note)layout.annotations=[{text:note,x:.5,y:.5,xref:'paper',yref:'paper',showarrow:false}]
  return formatPlotlyNumbers({data,layout},style)
}
