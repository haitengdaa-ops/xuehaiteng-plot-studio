import type { CanvasObject, FigureStyle } from '../types'
import { axisTitlePatch, resetAxisTitle } from '../charts/axisTitles'
type Props={titles:CanvasObject[];style:FigureStyle;selected?:string;onSelect:(id:string)=>void;onChange:(style:FigureStyle)=>void}
export function AxisTitlesPanel({titles,style,selected,onSelect,onChange}:Props){
  if(!titles.length)return null
  const active=titles.find(o=>o.id===selected)
  const patch=(p:Partial<CanvasObject>)=>active&&onChange(axisTitlePatch(style,active.id,p))
  const numeric=(label:string,key:'x'|'y'|'rotation'|'fontSize',min:number,max:number,step=1)=>active&&<label>{label}<input type="number" min={min} max={max} step={step} value={Math.round(active[key]*100)/100} onChange={e=>{if(e.target.value!=='')patch({[key]:Number(e.target.value)})}}/></label>
  return <div className="style-panel axis-titles-panel" data-testid="axis-titles-panel">
    <details className="style-section" open><summary>独立坐标轴名称</summary><div className="section-body">
      <small className="rule-note">点击或拖动图中的轴名；每根轴可单独编辑。三维轴名固定在画布，不随相机旋转。</small>
      <div className="axis-title-list">{titles.map(o=><button key={o.id} type="button" data-testid={'axis-title-select-'+o.id} aria-pressed={selected===o.id} className={selected===o.id?'active':''} onClick={()=>onSelect(o.id)}>{o.name} · {o.text||'空白'}{!o.visible?'（隐藏）':''}</button>)}</div>
      {active&&<>
        <label>轴名称<textarea data-testid="axis-title-text" rows={2} value={active.text} onChange={e=>patch({text:e.target.value})}/></label>
        <label>字体<input value={active.fontFamily} onChange={e=>patch({fontFamily:e.target.value})}/></label>
        <div className="segmented"><button type="button" data-testid="axis-title-horizontal" className={!active.vertical?'active':''} onClick={()=>patch({vertical:false,rotation:0})}>横排</button><button type="button" data-testid="axis-title-vertical" className={active.vertical?'active':''} onClick={()=>patch({vertical:true,rotation:0})}>竖排</button><button type="button" className={active.bold?'active':''} onClick={()=>patch({bold:!active.bold})}>粗体</button></div>
        <div className="two-col">{numeric('中心 X %','x',0,100,.1)}{numeric('中心 Y %','y',0,100,.1)}</div>
        <div className="two-col">{numeric('旋转 °','rotation',-180,180)}{numeric('字号','fontSize',6,64)}</div>
        <label>文字颜色<input type="color" value={active.color} onChange={e=>patch({color:e.target.value})}/></label>
        <div className="object-tools"><button type="button" onClick={()=>patch({visible:!active.visible})}>{active.visible?'隐藏轴名':'显示轴名'}</button><button type="button" onClick={()=>onChange(resetAxisTitle(style,active.id))}>恢复自动</button></div>
      </>}
    </div></details>
  </div>
}
