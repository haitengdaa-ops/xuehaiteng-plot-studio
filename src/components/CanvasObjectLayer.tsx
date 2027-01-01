import { useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import type { CanvasObject, FigureStyle } from '../types'
import { normalizeObjects, objectGeometry, objectMarkup, objectPosition, updateObject, textObjectSize } from '../charts/canvasObjects'
import { figureRenderSize } from '../charts/figureSizing'

type Props={style:FigureStyle;selected?:string;onSelect?:(id:string)=>void;onChange?:(style:FigureStyle)=>void}
type Session={object:CanvasObject;pointer:number;x:number;y:number;width:number;height:number;moved:boolean;resize:boolean}
export function CanvasObjectLayer({style,selected,onSelect,onChange}:Props){
  const session=useRef<Session|null>(null)
  const [draft,setDraft]=useState<CanvasObject|null>(null)
  const objects=normalizeObjects(style.canvasObjects),{width,height}=figureRenderSize(style)
  if(!objects.some(o=>o.visible))return null
  const rendered=objects.map(o=>draft?.id===o.id?draft:o)
  const active=rendered.find(o=>o.id===selected&&o.visible)
  const interactiveOrder=active&&onChange&&active.id.startsWith('__axis_title__:')?[...rendered.filter(o=>o.id!==active.id),active]:rendered
  const down=(e:ReactPointerEvent<SVGSVGElement>)=>{
    if(!onChange||e.button!==0)return
    const target=e.target as Element,id=target.closest('[data-object-id]')?.getAttribute('data-object-id')
    const o=objects.find(o=>o.id===id)
    if(!o||o.locked)return
    e.stopPropagation();e.preventDefault();onSelect?.(o.id)
    const box=e.currentTarget.getBoundingClientRect()
    session.current={object:o,pointer:e.pointerId,x:e.clientX,y:e.clientY,width:box.width,height:box.height,moved:false,resize:target.getAttribute('data-resize')==='true'}
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const next=(e:ReactPointerEvent<SVGSVGElement>,s:Session):CanvasObject=>{
    const dx=e.clientX-s.x,dy=e.clientY-s.y,o=s.object
    if(!s.resize)return {...o,...objectPosition(o,dx,dy,s.width,s.height)}
    const a=o.rotation*Math.PI/180,px=dx*width/Math.max(1,s.width),py=dy*height/Math.max(1,s.height)
    const lx=Math.cos(a)*px+Math.sin(a)*py,ly=-Math.sin(a)*px+Math.cos(a)*py
    if(o.kind==='text')return {...o,fontSize:Math.max(6,Math.min(64,o.fontSize+ly*.25+lx*.12))}
    return {...o,w:Math.max(1,Math.min(100,o.w+200*lx/width)),h:Math.max(1,Math.min(100,o.h+200*ly/height))}
  }
  const move=(e:ReactPointerEvent<SVGSVGElement>)=>{
    const s=session.current;if(!s||s.pointer!==e.pointerId)return
    e.stopPropagation()
    if(!s.moved&&Math.hypot(e.clientX-s.x,e.clientY-s.y)<3)return
    s.moved=true;setDraft(next(e,s))
  }
  const finish=(e:ReactPointerEvent<SVGSVGElement>,cancel=false)=>{
    const s=session.current;if(!s||s.pointer!==e.pointerId)return
    e.stopPropagation();session.current=null;setDraft(null)
    if(!cancel&&s.moved)onChange?.({...style,canvasObjects:updateObject(objects,s.object.id,next(e,s))})
    if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId)
  }
  const g=active?objectGeometry(active,width,height):null
  const bounds=active?.kind==='text'?textObjectSize(active):null
  const w=bounds?.w??g?.w??0
  const h=bounds?.h??g?.h??0
  return <svg className="canvas-object-layer" viewBox={'0 0 '+width+' '+height} aria-label="自由标注层" onPointerDown={down} onPointerMove={move} onPointerUp={e=>finish(e)} onPointerCancel={e=>finish(e,true)} onLostPointerCapture={e=>finish(e,true)}>
    <g dangerouslySetInnerHTML={{__html:interactiveOrder.map(o=>objectMarkup(o,width,height,Boolean(onChange))).join('')}}/>
    {onChange&&active&&g&&!active.locked&&<g data-object-id={active.id} transform={'translate('+g.cx+' '+g.cy+') rotate('+active.rotation+')'}>
      <rect x={-w/2-4} y={-h/2-4} width={w+8} height={h+8} fill="none" stroke="#168ee0" strokeDasharray="4 3" vectorEffect="non-scaling-stroke" style={{pointerEvents:'none'}}/>
      <rect data-resize="true" x={w/2} y={h/2} width={8} height={8} fill="#168ee0" stroke="white" style={{pointerEvents:'all',cursor:'nwse-resize'}}/>
    </g>}
  </svg>
}
