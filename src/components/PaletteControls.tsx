import { useState } from 'react'
import { Check, Plus, RotateCcw } from 'lucide-react'
import { PALETTES, CONTINUOUS_PALETTES, figureColors, rawFigureColors, seriesPalette, normalizeCustomPalette, applyBuiltinPalette, applyCustomPalette } from '../theme/palettes'
import type { CustomPalette, FigureStyle, TemplateId } from '../types'
type Props={style:FigureStyle;templateId:TemplateId;palettes:CustomPalette[];onChange:(style:FigureStyle)=>void;onAddPalette?:(palette:CustomPalette)=>void}
function Strip({colors}:{colors:readonly string[]}){
 return <span className="studio-palette-strip" aria-hidden="true">{colors.map((color,i)=><span key={i} style={{backgroundColor:color}}/>)}</span>
}
export function PaletteControls({style,templateId,palettes,onChange,onAddPalette}:Props){
 const [creating,setCreating]=useState(false)
 const [name,setName]=useState('我的配色')
 const [colors,setColors]=useState('')
 const [error,setError]=useState('')
 const custom=normalizeCustomPalette(style.customPalette)
 const saved=palettes.map(normalizeCustomPalette).filter((p):p is CustomPalette=>Boolean(p))
 const options=custom&&!saved.some(p=>p.id===custom.id)?[custom,...saved]:saved
 const overrideCount=Object.keys(style.seriesColors??{}).length
 const save=()=>{
   const raw=colors.trim().split(/[,，;\s]+/).filter(Boolean)
   if(raw.length<2||raw.length>64||raw.some(c=>!/^#?[0-9a-f]{6}$/i.test(c))){setError('请输入 2–64 个有效的六位 HEX 色码。');return}
   const palette={id:globalThis.crypto?.randomUUID?.()??'custom-'+Date.now(),name:name.trim()||'我的配色',colors:raw.map(c=>c.startsWith('#')?c:'#'+c)}
   onAddPalette?.(palette);onChange(applyCustomPalette(style,palette));setCreating(false);setError('')
 }
 const correlation=String(templateId).startsWith('correlation-')
 const paperHeatmap=templateId==='e-critic-heatmap'
 const continuous=CONTINUOUS_PALETTES.filter(p=>correlation?p.id==='RdBu'||p.id==='PuOr':paperHeatmap?p.id==='YlGnBu'||p.id==='Viridis':true)
 const semantic=['stage-mean-decay','critic-weights','mc-winrate'].includes(templateId)
 return <div className="studio-palette-controls" data-testid="studio-palette-controls">
   <div className="studio-palette-current"><span>当前配色 · {custom?.name??PALETTES.find(p=>p.id===style.paletteId)?.name??'Nature 经典'}</span><Strip colors={figureColors(style)}/></div>
   <div className="studio-palette-grid" role="group" aria-label="分类配色">
    {PALETTES.map(p=>{const active=!custom&&style.paletteId===p.id;return <button type="button" key={p.id} className={'studio-palette-choice'+(active?' active':'')} aria-pressed={active} data-testid={'palette-'+p.id} title={p.note} onClick={()=>onChange(applyBuiltinPalette(style,p.id))}><span className="studio-palette-name">{p.name}{active&&<Check size={12}/>}</span><Strip colors={seriesPalette(p.colors,p.kind==='sequential')}/></button>})}
    {options.map(p=>{const active=custom?.id===p.id;return <button type="button" key={p.id} className={'studio-palette-choice'+(active?' active':'')} aria-pressed={active} title={p.name} onClick={()=>onChange(applyCustomPalette(style,p))}><span className="studio-palette-name">{p.name}{active&&<Check size={12}/>}</span><Strip colors={seriesPalette(p.colors)}/></button>})}
   </div>
   <button type="button" className="studio-palette-add" aria-expanded={creating} onClick={()=>{setCreating(!creating);setColors(rawFigureColors(style).join(', '));setError('')}}><Plus size={14}/> 自定义配色</button>
   {creating&&<div className="studio-palette-form"><label>方案名称<input value={name} onChange={e=>setName(e.target.value)}/></label><label>HEX 色码<textarea rows={3} value={colors} onChange={e=>setColors(e.target.value)}/></label>{error&&<small role="alert">{error}</small>}<button type="button" onClick={save}>保存并应用</button></div>}
   {overrideCount>0&&<div className="studio-palette-override"><small>保留 {overrideCount} 项单独设置的系列颜色</small><button type="button" onClick={()=>onChange({...style,seriesColors:{}})}><RotateCcw size={12}/> 恢复统一配色</button></div>}
   {semantic&&<small className="rule-note">论文评价图保留原有分类及阈值语义色，单独系列可在图形样式中调整。</small>}
   <span className="studio-palette-heading">连续 / 发散色阶</span>
   <div className="studio-palette-grid" role="group" aria-label="连续色阶">
     {continuous.map(p=><button key={p.id} type="button" className={'studio-palette-choice'+(style.continuousColormap===p.id?' active':'')} aria-pressed={style.continuousColormap===p.id} data-testid={'colormap-'+p.id} onClick={()=>onChange({...style,continuousColormap:p.id})}><span className="studio-palette-name">{p.id}{style.continuousColormap===p.id&&<Check size={12}/>}</span><span className="studio-palette-gradient" style={{backgroundImage:'linear-gradient(90deg,'+p.colors.join(',')+')'}}/></button>)}
   </div>
   <small className="rule-note">分类色卡显示白底优化后的实际系列色；过浅的自动系列色适度加深。连续色阶保留原始渐变，坐标框线与参考网格不随配色改变。手动指定的颜色仍保留。</small>
 </div>
}
