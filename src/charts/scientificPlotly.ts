import type { FigureStyle, Sheet, TemplateId } from '../types'
import { parseNumber } from '../engine/stats'
import { paletteById } from '../theme/palettes'
export const SCIENTIFIC_PLOTLY_IDS = ["spectral-waterfall-3d","contour-observations","surface-observations"] as const
type Id=typeof SCIENTIFIC_PLOTLY_IDS[number]
export function isScientificPlotly(id:TemplateId):id is Id{return (SCIENTIFIC_PLOTLY_IDS as readonly string[]).includes(id)}
export function scientificPayload(id:Id,sheet:Sheet,style:FigureStyle){
  const data:Record<string,unknown>[]=[]
  const palette=paletteById(style.paletteId).colors
  const layout:Record<string,unknown>={title:{text:style.title,font:{size:style.titleSize}},paper_bgcolor:'#fff',plot_bgcolor:'#fff',font:{family:style.fontFamily,size:style.fontSize},showlegend:style.showLegend,margin:{l:65,r:60,t:65,b:65}}
  const axis=(text:string)=>({title:{text},showgrid:style.showGrid,zeroline:false})
  const color=(key:string,i:number)=>style.seriesColors?.[key]??palette[i%palette.length]
  const label=(key:string)=>style.seriesLabels?.[key]??key
  const value=(r:string[],i:number)=>parseNumber(r[i]??'')
  const opacity=style.seriesOpacity/100
  const cmap=style.continuousColormap==='YlGnBu'?'YlGnBu':style.continuousColormap==='RdBu'?'RdBu':style.continuousColormap==='PuOr'?'PuOr':'Viridis'
  let note=''
  if(id==='spectral-waterfall-3d'){
    const groups=new Map<string,{x:number,y:number}[]>()
    for(const r of sheet.rows){const x=value(r,1),y=value(r,2),key=r[0]?.trim();if(key&&x!==null&&y!==null){const a=groups.get(key)??[];a.push({x,y});groups.set(key,a)}}
    const names=[...groups.keys()]
    names.forEach((key,i)=>{if(style.hiddenSeries?.includes(key))return;const a=groups.get(key)!.slice().sort((a,b)=>a.x-b.x);data.push({type:'scatter3d',mode:'lines',name:label(key),x:a.map(p=>p.x),y:a.map(()=>i),z:a.map(p=>p.y),line:{color:color(key,i),width:style.lineWidth+1},opacity})})
    layout.scene={xaxis:axis(style.xlabel),yaxis:{...axis(style.ylabel),tickvals:names.map((_,i)=>i),ticktext:names},zaxis:axis(style.y2label),camera:{eye:{x:1.5,y:1.7,z:1.0}}}
  }else{
    const pts=sheet.rows.flatMap(r=>{const x=value(r,0),y=value(r,1),z=value(r,2),obs=value(r,3);return x!==null&&y!==null?[{x,y,z,obs}]:[]})
    const xs=[...new Set(pts.map(r=>r.x))].sort((a,b)=>a-b),ys=[...new Set(pts.map(r=>r.y))].sort((a,b)=>a-b)
    const cell=new Map<string,number|null>();let duplicate=false
    for(const r of pts){const key=JSON.stringify([r.x,r.y]);if(cell.has(key)&&r.z!==null&&cell.get(key)!==null&&cell.get(key)!==r.z)duplicate=true;else if(r.z!==null||!cell.has(key))cell.set(key,r.z)}
    const z=ys.map(y=>xs.map(x=>cell.get(JSON.stringify([x,y]))??null))
    const obs=pts.filter(r=>r.obs!==null)
    if(duplicate||xs.length<2||ys.length<2||!z.some(r=>r.some(x=>x!==null)))note='需要至少 2×2 模型网格，且同坐标不能有冲突模型值。'
    else if(id==='contour-observations'){
      if(!style.hiddenSeries?.includes('模型等高线'))data.push({type:'contour',name:label('模型等高线'),x:xs,y:ys,z,colorscale:cmap,connectgaps:false,contours:{coloring:'heatmap',showlabels:true},colorbar:{title:{text:style.y2label}}})
      if(!style.hiddenSeries?.includes('实验测点'))data.push({type:'scatter',mode:'markers',name:label('实验测点'),x:obs.map(r=>r.x),y:obs.map(r=>r.y),customdata:obs.map(r=>r.obs),hovertemplate:'X=%{x}<br>Y=%{y}<br>实验=%{customdata}<extra></extra>',marker:{color:color('实验测点',1),size:style.symbolSize,line:{color:'#fff',width:1}},opacity})
      layout.xaxis=axis(style.xlabel);layout.yaxis=axis(style.ylabel)
    }else{
      if(!style.hiddenSeries?.includes('模型曲面'))data.push({type:'surface',name:label('模型曲面'),x:xs,y:ys,z,colorscale:cmap,connectgaps:false,opacity:Math.min(.8,opacity),colorbar:{title:{text:style.y2label}}})
      if(!style.hiddenSeries?.includes('实验测点'))data.push({type:'scatter3d',mode:'markers',name:label('实验测点'),x:obs.map(r=>r.x),y:obs.map(r=>r.y),z:obs.map(r=>r.obs),marker:{color:color('实验测点',1),size:style.symbolSize*.6,line:{color:'#fff',width:1}},opacity})
      layout.scene={xaxis:axis(style.xlabel),yaxis:axis(style.ylabel),zaxis:axis(style.y2label),camera:{eye:{x:1.5,y:1.5,z:1.1}}}
    }
  }
  if(note)layout.annotations=[{text:note,x:.5,y:.5,xref:'paper',yref:'paper',showarrow:false}]
  return {data,layout}
}
