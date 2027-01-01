import type { CanvasObject, CanvasObjectKind, FigureStyle } from '../types'
import { figureRenderSize } from './figureSizing'

export const OBJECT_LABELS: Record<CanvasObjectKind,string> = {text:'文字',arrow:'箭头',rect:'矩形',ellipse:'椭圆'}
const clamp=(n:unknown,lo:number,hi:number,fallback:number)=>typeof n==='number'&&Number.isFinite(n)?Math.max(lo,Math.min(hi,n)):fallback
const hex=(s:unknown,fallback:string)=>typeof s==='string'&&/^#[0-9a-f]{6}$/i.test(s)?s:fallback
export function normalizeObject(raw: CanvasObject): CanvasObject {
  const kind=Object.prototype.hasOwnProperty.call(OBJECT_LABELS,raw.kind)?raw.kind:'text'
  return {id:String(raw.id).slice(0,100),kind,name:String(raw.name??OBJECT_LABELS[kind]).slice(0,100),
    x:clamp(raw.x,0,100,50),y:clamp(raw.y,0,100,45),w:clamp(raw.w,1,100,20),h:clamp(raw.h,1,100,15),
    rotation:clamp(raw.rotation,-180,180,0),text:String(raw.text??'').slice(0,2000),
    fontSize:clamp(raw.fontSize,6,64,16),fontFamily:String(raw.fontFamily??'Arial, sans-serif').slice(0,200),
    bold:raw.bold===true,vertical:raw.vertical===true,color:hex(raw.color,'#1a1a1a'),fill:hex(raw.fill,'#dbeafe'),
    filled:raw.filled===true,strokeWidth:clamp(raw.strokeWidth,.5,12,1.5),opacity:clamp(raw.opacity,0,100,100),
    visible:raw.visible!==false,locked:raw.locked===true}
}
export function normalizeObjects(raw: unknown): CanvasObject[] {
  if(!Array.isArray(raw))return []
  const ids=new Set<string>(),out:CanvasObject[]=[]
  for(const row of raw.slice(0,400)){
    if(!row||typeof row!=='object'||typeof row.id!=='string'||!row.id||ids.has(row.id.slice(0,100)))continue
    const o=normalizeObject(row);ids.add(o.id);out.push(o)
  }
  return out
}
export function newObject(kind:CanvasObjectKind,id:string,fontFamily:string):CanvasObject {
  return normalizeObject({id,kind,name:OBJECT_LABELS[kind],x:50,y:45,w:kind==='arrow'?22:20,h:kind==='arrow'?8:15,
    rotation:0,text:kind==='text'?'新建文字标注':'',fontSize:16,fontFamily,bold:false,vertical:false,
    color:'#1a1a1a',fill:'#dbeafe',filled:false,strokeWidth:1.5,opacity:100,visible:true,locked:false})
}
export function updateObject(objects:CanvasObject[],id:string,patch:Partial<CanvasObject>):CanvasObject[]{
  return objects.map(o=>o.id===id?normalizeObject({...o,...patch,id:o.id}):o)
}
export function reorderObject(objects:CanvasObject[],id:string,direction:-1|1):CanvasObject[]{
  const i=objects.findIndex(o=>o.id===id),j=i+direction
  if(i<0||j<0||j>=objects.length)return objects
  const next=objects.slice();[next[i],next[j]]=[next[j],next[i]];return next
}
export function objectLines(o:CanvasObject):string[]{
  return o.vertical?o.text.split('\n').flatMap(line=>Array.from(line).length?Array.from(line):['']):o.text.split('\n')
}
export function textObjectSize(o:CanvasObject):{w:number;h:number}{
  const lines=objectLines(o),f=o.fontSize
  const units=Math.max(1,...lines.map(line=>Array.from(line).reduce((sum,char)=>sum+(/[^\x00-\x7F]/.test(char)?1:.62),0)))
  return {w:Math.max(16,units*f+8),h:Math.max(16,lines.length*f*1.2+8)}
}
export function objectGeometry(o:CanvasObject,width:number,height:number){
  const cx=o.x*width/100,cy=o.y*height/100,w=o.w*width/100,h=o.h*height/100
  const x0=-w/2,y0=h/2,x1=w/2,y1=-h/2,length=Math.hypot(w,h)
  const ux=w/length,uy=-h/length,head=Math.min(length*.35,Math.max(7,o.strokeWidth*4)),half=head*.42
  return {cx,cy,w,h,x0,y0,x1,y1,ax:x1-ux*head-uy*half,ay:y1-uy*head+ux*half,bx:x1-ux*head+uy*half,by:y1-uy*head-ux*half}
}
const escape=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;')
export function objectMarkup(o:CanvasObject,width:number,height:number,interactive=false):string{
  if(!o.visible)return ''
  const g=objectGeometry(o,width,height),{cx,cy,w,h}=g
  const fill=o.filled?o.fill:'none',ink=o.color,stroke=o.strokeWidth
  const hit=interactive&&!o.locked
  let shape=''
  if(o.kind==='text'){
    const lines=objectLines(o),bounds=textObjectSize(o)
    const box=hit?'<rect data-text-hit="true" data-object-hit="true" x="'+(-bounds.w/2)+'" y="'+(-bounds.h/2)+'" width="'+bounds.w+'" height="'+bounds.h+'" fill="transparent" stroke="none" pointer-events="all"/>':''
    shape=box+'<text text-anchor="middle" font-family="'+escape(o.fontFamily)+'" font-size="'+o.fontSize+'" font-weight="'+(o.bold?'bold':'normal')+'" fill="'+ink+'">'+lines.map((line,i)=>'<tspan x="0" y="'+((i-(lines.length-1)/2)*o.fontSize*1.2+o.fontSize*.34)+'">'+escape(line)+'</tspan>').join('')+'</text>'
  }else if(o.kind==='rect'){
    const box=hit?'<rect data-object-hit="true" x="'+(-w/2)+'" y="'+(-h/2)+'" width="'+w+'" height="'+h+'" fill="transparent" stroke="none" pointer-events="all"/>':''
    shape=box+'<rect x="'+(-w/2)+'" y="'+(-h/2)+'" width="'+w+'" height="'+h+'" fill="'+fill+'" stroke="'+ink+'" stroke-width="'+stroke+'"/>'
  }else if(o.kind==='ellipse'){
    const box=hit?'<ellipse data-object-hit="true" cx="0" cy="0" rx="'+w/2+'" ry="'+h/2+'" fill="transparent" stroke="none" pointer-events="all"/>':''
    shape=box+'<ellipse cx="0" cy="0" rx="'+w/2+'" ry="'+h/2+'" fill="'+fill+'" stroke="'+ink+'" stroke-width="'+stroke+'"/>'
  }else{
    const box=hit?'<rect data-object-hit="true" x="'+(-w/2)+'" y="'+(-h/2)+'" width="'+w+'" height="'+h+'" fill="transparent" stroke="none" pointer-events="all"/><line data-object-hit="true" x1="'+g.x0+'" y1="'+g.y0+'" x2="'+g.x1+'" y2="'+g.y1+'" stroke="transparent" stroke-width="'+Math.max(14,stroke+10)+'" pointer-events="stroke"/>':''
    const handles=hit?'<circle data-endpoint="start" cx="'+g.x0+'" cy="'+g.y0+'" r="6" fill="#ffffff" stroke="#168ee0" stroke-width="1.4" pointer-events="all"/><circle data-endpoint="end" cx="'+g.x1+'" cy="'+g.y1+'" r="6" fill="#ffffff" stroke="#168ee0" stroke-width="1.4" pointer-events="all"/>':''
    shape=box+'<line x1="'+g.x0+'" y1="'+g.y0+'" x2="'+g.x1+'" y2="'+g.y1+'" stroke="'+ink+'" stroke-width="'+stroke+'"/><polygon points="'+g.x1+','+g.y1+' '+g.ax+','+g.ay+' '+g.bx+','+g.by+'" fill="'+ink+'"/>'+handles
  }
  return '<g transform="translate('+cx+' '+cy+') rotate('+o.rotation+')" opacity="'+o.opacity/100+'"'+(interactive?' data-object-id="'+escape(o.id)+'" style="pointer-events:'+(o.locked?'none':'all')+';cursor:grab"':'')+'>'+shape+'</g>'
}
export function objectsSvg(style:FigureStyle):string{
  const {width,height}=figureRenderSize(style)
  return '<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'" viewBox="0 0 '+width+' '+height+'">'+normalizeObjects(style.canvasObjects).map(o=>objectMarkup(o,width,height)).join('')+'</svg>'
}
export function objectPosition(start:CanvasObject,dx:number,dy:number,width:number,height:number):{x:number;y:number}{
  return {x:Math.max(0,Math.min(100,start.x+100*dx/Math.max(1,width))),y:Math.max(0,Math.min(100,start.y+100*dy/Math.max(1,height)))}
}
export function snapObjectPosition(x:number,y:number):{x:number;y:number}{
  const snap=(value:number)=>{
    const clamped=Math.max(0,Math.min(100,value))
    for(const target of [0,50,100]) if(Math.abs(clamped-target)<=1.2) return target
    return Math.round(clamped*2)/2
  }
  return {x:snap(x),y:snap(y)}
}
export function arrowEndpoints(o:CanvasObject,width:number,height:number){
  const g=objectGeometry(o,width,height),a=o.rotation*Math.PI/180
  const rot=(x:number,y:number)=>({x:g.cx+x*Math.cos(a)-y*Math.sin(a),y:g.cy+x*Math.sin(a)+y*Math.cos(a)})
  return {start:rot(g.x0,g.y0),end:rot(g.x1,g.y1)}
}
export function arrowFromPoints(start:{x:number;y:number},end:{x:number;y:number},width:number,height:number,aspect=1):Pick<CanvasObject,'x'|'y'|'w'|'h'|'rotation'>{
  const dx=end.x-start.x,dy=end.y-start.y,length=Math.max(8,Math.hypot(dx,dy))
  const ratio=Math.max(.18,Math.min(2.4,aspect||1))
  const boxW=length/Math.hypot(1,ratio),boxH=boxW*ratio
  const local=Math.atan2(-boxH,boxW),angle=Math.atan2(dy,dx)
  let rotation=(angle-local)*180/Math.PI
  if(rotation>180)rotation-=360
  if(rotation<-180)rotation+=360
  const snapped=snapObjectPosition(((start.x+end.x)/2)*100/Math.max(1,width),((start.y+end.y)/2)*100/Math.max(1,height))
  return {x:snapped.x,y:snapped.y,w:Math.max(1,Math.min(100,boxW*100/Math.max(1,width))),h:Math.max(1,Math.min(100,boxH*100/Math.max(1,height))),rotation}
}
