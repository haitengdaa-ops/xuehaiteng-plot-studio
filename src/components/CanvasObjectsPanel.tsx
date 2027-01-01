import { ArrowDown, ArrowUp, Copy, Eye, EyeOff, Lock, Unlock, Trash2, Type, Square, Circle, ArrowUpRight } from 'lucide-react'
import type { CanvasObject, CanvasObjectKind, FigureStyle } from '../types'
import { newObject, normalizeObjects, OBJECT_LABELS, reorderObject, updateObject } from '../charts/canvasObjects'

type Props={style:FigureStyle;selected?:string;onSelect:(id:string)=>void;onChange:(style:FigureStyle)=>void}
export function CanvasObjectsPanel({style,selected,onSelect,onChange}:Props){
  const objects=normalizeObjects(style.canvasObjects),active=objects.find(o=>o.id===selected)
  const commit=(next:CanvasObject[])=>onChange({...style,canvasObjects:next})
  const patch=(id:string,value:Partial<CanvasObject>)=>commit(updateObject(objects,id,value))
  const id=()=>globalThis.crypto?.randomUUID?.()??('object-'+Date.now()+'-'+Math.random().toString(36).slice(2))
  const add=(kind:CanvasObjectKind)=>{const o=newObject(kind,id(),style.fontFamily);commit([...objects,o]);onSelect(o.id)}
  const duplicate=()=>{if(!active)return;const o={...active,id:id(),name:active.name+' 副本',x:Math.min(100,active.x+4),y:Math.min(100,active.y+4),locked:false};commit([...objects,o]);onSelect(o.id)}
  const remove=()=>{if(!active)return;commit(objects.filter(o=>o.id!==active.id));onSelect('')}
  const number=(label:string,key:'x'|'y'|'w'|'h'|'rotation'|'fontSize'|'strokeWidth'|'opacity',min:number,max:number,step=1)=>active&&<label>{label}<input type="number" min={min} max={max} step={step} value={Math.round(active[key]*100)/100} onChange={e=>{if(e.target.value!=='')patch(active.id,{[key]:Number(e.target.value)})}}/></label>
  return <div className="style-panel canvas-objects-panel" data-testid="canvas-objects-panel">
    <div className="object-tools">
      {([{kind:'text',icon:Type},{kind:'arrow',icon:ArrowUpRight},{kind:'rect',icon:Square},{kind:'ellipse',icon:Circle}] as const).map(({kind,icon:Icon})=><button type="button" key={kind} data-testid={'add-object-'+kind} disabled={objects.length>=200} onClick={()=>add(kind)}><Icon size={15}/>{OBJECT_LABELS[kind]}</button>)}
    </div>
    <small className="rule-note">拖动对象移动，拖动蓝色角点缩放。箭头可整体拖动，也可拖两端圆点。图层从上到下为由前到后。</small>
    <div className="object-layer-list">
      {objects.length===0&&<p className="rule-note">暂无自由标注</p>}
      {objects.slice().reverse().map(o=><div key={o.id} className={'object-layer-row'+(selected===o.id?' is-selected':'')}>
        <button type="button" className="object-layer-name" aria-pressed={selected===o.id} onClick={()=>onSelect(o.id)}>{OBJECT_LABELS[o.kind]} · {o.name}</button>
        <button type="button" title={o.visible?'隐藏':'显示'} aria-label={o.visible?'隐藏图层':'显示图层'} onClick={()=>patch(o.id,{visible:!o.visible})}>{o.visible?<Eye size={14}/>:<EyeOff size={14}/>}</button>
        <button type="button" title={o.locked?'解锁':'锁定'} aria-label={o.locked?'解锁图层':'锁定图层'} onClick={()=>patch(o.id,{locked:!o.locked})}>{o.locked?<Lock size={14}/>:<Unlock size={14}/>}</button>
      </div>)}
    </div>
    {active&&<details className="style-section" open><summary>对象属性</summary><div className="section-body">
      <div className="object-tools"><button type="button" disabled={objects.indexOf(active)===objects.length-1} onClick={()=>commit(reorderObject(objects,active.id,1))}><ArrowUp size={14}/>前移</button><button type="button" disabled={objects.indexOf(active)===0} onClick={()=>commit(reorderObject(objects,active.id,-1))}><ArrowDown size={14}/>后移</button><button type="button" disabled={objects.length>=200} onClick={duplicate}><Copy size={14}/>复制</button><button type="button" disabled={active.locked} onClick={remove}><Trash2 size={14}/>删除</button></div>
      <fieldset disabled={active.locked} className="object-properties">
        <label>图层名称<input value={active.name} onChange={e=>patch(active.id,{name:e.target.value})}/></label>
        {active.kind==='text'&&<><label>标注文字<textarea rows={3} value={active.text} onChange={e=>patch(active.id,{text:e.target.value})}/></label><div className="segmented"><button type="button" aria-pressed={!active.vertical} className={!active.vertical?'active':''} onClick={()=>patch(active.id,{vertical:false})}>横排</button><button type="button" aria-pressed={active.vertical} className={active.vertical?'active':''} onClick={()=>patch(active.id,{vertical:true})}>竖排</button><button type="button" aria-pressed={active.bold} className={active.bold?'active':''} onClick={()=>patch(active.id,{bold:!active.bold})}>粗体</button></div><label>字体<input value={active.fontFamily} onChange={e=>patch(active.id,{fontFamily:e.target.value})}/></label></>}
        <div className="two-col">{number('中心 X %','x',0,100,.1)}{number('中心 Y %','y',0,100,.1)}</div>
        {active.kind!=='text'&&<div className="two-col">{number('宽度 %','w',1,100,.1)}{number('高度 %','h',1,100,.1)}</div>}
        <div className="two-col">{number('旋转 °','rotation',-180,180)}{active.kind==='text'?number('字号','fontSize',6,64):number('线宽','strokeWidth',.5,12,.5)}</div>
        <div className="two-col"><label>颜色<input type="color" value={active.color} onChange={e=>patch(active.id,{color:e.target.value})}/></label>{number('不透明度 %','opacity',0,100)}</div>
        {(active.kind==='rect'||active.kind==='ellipse')&&<><label className="object-check"><input type="checkbox" checked={active.filled} onChange={e=>patch(active.id,{filled:e.target.checked})}/>填充</label>{active.filled&&<label>填充色<input type="color" value={active.fill} onChange={e=>patch(active.id,{fill:e.target.value})}/></label>}</>}
      </fieldset>
    </div></details>}
  </div>
}
