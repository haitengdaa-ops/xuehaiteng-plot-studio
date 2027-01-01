import type { CanvasObject, FigureStyle } from '../types'
import { newObject, normalizeObject } from './canvasObjects'

type Dict=Record<string,unknown>
type Size={width:number;height:number}
const list=(v:unknown):Dict[]=>Array.isArray(v)?v as Dict[]:v&&typeof v==='object'?[v as Dict]:[]
const dict=(v:unknown):Dict=>v&&typeof v==='object'&&!Array.isArray(v)?v as Dict:{}
const num=(v:unknown,fallback:number)=>typeof v==='number'&&Number.isFinite(v)?v:fallback
const px=(v:unknown,total:number,fallback:number)=>typeof v==='string'&&v.endsWith('%')?num(Number.parseFloat(v),fallback/total*100)*total/100:num(typeof v==='string'?Number(v):v,fallback)
const bounded=(n:number)=>Math.max(2,Math.min(98,n))
export const AXIS_TITLE_PREFIX='__axis_title__:'
export function isAxisTitle(id:string):boolean{return id.startsWith(AXIS_TITLE_PREFIX)}
export function axisTitlePatch(style:FigureStyle,id:string,patch:Partial<CanvasObject>):FigureStyle{
  if(!isAxisTitle(id))return style
  return {...style,axisTitleOverrides:{...style.axisTitleOverrides,[id]:{...style.axisTitleOverrides?.[id],...patch}}}
}
export function resetAxisTitle(style:FigureStyle,id:string):FigureStyle{
  const next={...style.axisTitleOverrides};delete next[id]
  return {...style,axisTitleOverrides:next}
}
function make(style:FigureStyle,id:string,name:string,text:string,x:number,y:number,rotation:number,paint:Dict):CanvasObject{
  const color=typeof paint.color==='string'&&/^#[0-9a-f]{6}$/i.test(paint.color)?paint.color:'#1a1a1a'
  const o={...newObject('text',AXIS_TITLE_PREFIX+id,typeof paint.fontFamily==='string'?paint.fontFamily:typeof paint.family==='string'?paint.family:style.fontFamily),
    name,text,x:bounded(x),y:bounded(y),rotation,fontSize:num(paint.fontSize,num(paint.size,style.fontSize+1)),color,bold:paint.fontWeight==='bold'||paint.weight==='bold'}
  const override=style.axisTitleOverrides?.[o.id]
  return normalizeObject({...o,...override,id:o.id,kind:'text',name:o.name,locked:false})
}
function gridRect(g:Dict,size:Size){
  const {width:w,height:h}=size,l=px(g.left,w,w*.12),t=px(g.top,h,h*.09)
  return {l,t,w:Math.max(1,px(g.width,w,w-l-px(g.right,w,w*.06))),h:Math.max(1,px(g.height,h,h-t-px(g.bottom,h,h*.14)))}
}
// One object per named Cartesian axis. Grid index, side and actual axis index
// are retained; empty mirror axes and unnamed axes do not generate labels.
export function cartesianAxisTitles(option:unknown,style:FigureStyle,size:Size):CanvasObject[]{
  const cfg=dict(option),grids=list(cfg.grid),out:CanvasObject[]=[]
  for(const dim of ['x','y'] as const){
    list(cfg[dim+'Axis']).forEach((a,i)=>{
      if(a.show===false||typeof a.name!=='string'||!a.name||String(a.id??'').startsWith('__axis_mirror_'))return
      if(dim==='x'&&style.showXAxisName===false||dim==='y'&&style.showYAxisName===false)return
      const side=dim==='x'?(a.position==='top'?'top':'bottom'):(a.position==='right'?'right':'left')
      const gi=num(a.gridIndex,0),g=gridRect(grids[gi]??{},size)
      const gap=num(a.nameGap,dim==='x'?32:43)+num(a.offset,0)
      const middle=a.nameLocation==null||a.nameLocation==='middle'||a.nameLocation==='center'
      const end=a.nameLocation!=='start'
      let x=dim==='x'?(middle?g.l+g.w/2:end?g.l+g.w:g.l):side==='right'?g.l+g.w+gap:g.l-gap
      let y=dim==='y'?(middle?g.t+g.h/2:end?g.t:g.t+g.h):side==='top'?g.t-gap:g.t+g.h+gap
      if(a.inverse===true&&!middle){if(dim==='x')x=g.l+g.w-(x-g.l);else y=g.t+g.h-(y-g.t)}
      const angle=num(a.nameRotate,dim==='y'&&middle?90:0)
      out.push(make(style,'ec:'+dim+':'+i,dim.toUpperCase()+'轴 · '+(side==='top'?'上':side==='bottom'?'下':side==='right'?'右':'左')+(grids.length>1?' · 子图 '+(gi+1):''),a.name,x/size.width*100,y/size.height*100,-angle,dict(a.nameTextStyle)))
    })
  }
  return out
}
export function stripCartesianAxisTitles<T>(option:T):T{
  const cfg=dict(option),next={...cfg}
  for(const key of ['xAxis','yAxis']){
    const axes=cfg[key]
    if(!axes)continue
    const clean=list(axes).map(a=>({...a,name:''}))
    next[key]=Array.isArray(axes)?clean:clean[0]
  }
  return next as T
}
function domain(v:unknown):[number,number]{return Array.isArray(v)&&v.length===2?[num(v[0],0),num(v[1],1)]:[0,1]}
function titleText(a:Dict):string{const t=a.title;return typeof t==='string'?t:typeof dict(t).text==='string'?String(dict(t).text):''}
function blankTitle(a:Dict):Dict{return {...a,title:{...dict(a.title),text:''}}}
export function plotlyAxisTitles(payload:{layout:unknown;data:unknown[]},style:FigureStyle,size:Size):CanvasObject[]{
  const layout=dict(payload.layout),m=dict(layout.margin),w=size.width,h=size.height
  const left=num(m.l,12),right=num(m.r,12),top=num(m.t,36),bottom=num(m.b,36)
  const pw=Math.max(1,w-left-right),ph=Math.max(1,h-top-bottom),out:CanvasObject[]=[]
  const point=(dx:number,dy:number)=>[(left+dx*pw)/w*100,(top+(1-dy)*ph)/h*100]
  const add=(id:string,name:string,a:Dict,dx:number,dy:number,angle=0)=>{
    const text=titleText(a);if(!text||a.visible===false)return
    const [x,y]=point(dx,dy);out.push(make(style,id,name,text,x,y,angle,dict(dict(a.title).font)))
  }
  for(const [key,value] of Object.entries(layout)){
    if(!/^scene\d*$/.test(key))continue
    const scene=dict(value),d=dict(scene.domain),[x0,x1]=domain(d.x),[y0,y1]=domain(d.y),dx=x1-x0,dy=y1-y0
    // WebGL scene text is not a draggable DOM element. Use independent paper
    // anchors, initially outside the projected scene; camera rotation does not
    // change a user-positioned axis title.
    if(style.showXAxisName!==false)add('pl:'+key+':x','三维 X 轴',dict(scene.xaxis),x0+dx*.76,y0+dy*.075)
    if(style.showYAxisName!==false)add('pl:'+key+':y','三维 Y 轴',dict(scene.yaxis),x0+dx*.26,y0+dy*.075)
    add('pl:'+key+':z','三维 Z 轴',dict(scene.zaxis),x0+dx*.055,y0+dy*.53)
  }
  for(const [key,value] of Object.entries(layout)){
    if(!/^[xy]axis\d*$/.test(key))continue
    const a=dict(value),dim=key[0],d=domain(a.domain),other=dict(layout[(dim==='x'?'y':'x')+'axis'+key.slice(5)]),od=domain(other.domain)
    if(dim==='x'&&style.showXAxisName!==false)add('pl:'+key,'二维 X 轴',a,(d[0]+d[1])/2,od[0]-Math.min(.15,36/ph))
    if(dim==='y'&&style.showYAxisName!==false)add('pl:'+key,'二维 Y 轴',a,od[0]-Math.min(.12,36/pw),(d[0]+d[1])/2,-90)
  }
  payload.data.forEach((trace,i)=>{
    const t=dict(trace),bar=dict(t.colorbar)
    if(t.showscale===false||!titleText(bar))return
    add('pl:colorbar:'+i,'色标标题',bar,num(bar.x,1.015)+.03,num(bar.y,.5)+num(bar.len,.76)/2+.045)
  })
  return out
}
export function stripPlotlyAxisTitles<T extends {layout:unknown;data:unknown[]}>(payload:T):T{
  const layout={...dict(payload.layout)}
  for(const [key,value] of Object.entries(layout)){
    if(/^scene\d*$/.test(key)){const scene={...dict(value)};for(const dim of ['xaxis','yaxis','zaxis'])if(scene[dim])scene[dim]=blankTitle(dict(scene[dim]));layout[key]=scene}
    else if(/^[xy]axis\d*$/.test(key))layout[key]=blankTitle(dict(value))
  }
  const data=payload.data.map(trace=>{const t=dict(trace);return t.colorbar?{...t,colorbar:blankTitle(dict(t.colorbar))}:trace})
  return {...payload,layout,data} as T
}
export function withAxisObjects(style:FigureStyle,titles:CanvasObject[]):FigureStyle{
  return {...style,canvasObjects:[...titles,...(style.canvasObjects??[]).filter(o=>!isAxisTitle(o.id))]}
}
