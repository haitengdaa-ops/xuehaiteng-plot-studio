import { editTitle, titleAnchor, titleContent, titleOrient } from '../charts/titleLayout'
import type { FigureStyle } from '../types'

type Props={style:FigureStyle;onChange:(style:FigureStyle)=>void;compact?:boolean}

export function TitleLayoutControls({style,onChange,compact}:Props){
  const anchor=titleAnchor(style)
  const setPosition=(axis:'leftPct'|'topPct',value:number)=>{
    if(!Number.isFinite(value))return
    onChange({...style,titlePosition:{...(anchor??{leftPct:35,topPct:3}),[axis]:Math.max(2,Math.min(92,value))}})
  }
  const reset=()=>{const next={...style};delete next.titlePosition;onChange(next)}
  return <div className="title-layout-controls" data-testid="title-layout-controls">
    {!compact&&<label>主标题<input data-testid="title-main-text" value={titleContent(style)} onChange={e=>onChange(editTitle(style,e.target.value))}/></label>}
    <label>副标题<input data-testid="title-subtitle-text" value={style.subtitle} onChange={e=>onChange({...style,subtitle:e.target.value,showTitle:true})}/></label>
    <div className="axis-block"><span>标题排列</span><div className="segmented title-orient-toggle" role="group" aria-label="标题排列">
      {(['horizontal','vertical'] as const).map(orient=><button key={orient} type="button" data-testid={'title-orient-'+orient} aria-pressed={titleOrient(style)===orient} className={titleOrient(style)===orient?'active':''} onClick={()=>onChange({...style,titleOrient:orient,showTitle:true})}>{orient==='horizontal'?'横排':'竖排'}</button>)}
    </div></div>
    <div className="two-col">
      <label>水平位置 %<input type="number" min={2} max={92} step={.1} placeholder="自动" value={anchor?.leftPct??''} data-testid="title-position-x" onChange={e=>e.target.value!==''&&setPosition('leftPct',Number(e.target.value))}/></label>
      <label>垂直位置 %<input type="number" min={2} max={92} step={.1} placeholder="自动" value={anchor?.topPct??''} data-testid="title-position-y" onChange={e=>e.target.value!==''&&setPosition('topPct',Number(e.target.value))}/></label>
    </div>
    <button type="button" data-testid="title-reset-position" onClick={reset}>恢复自动位置</button>
    <small className="rule-note">点击标题可编辑格式，按住标题拖动；位置以画布左上角为基准。</small>
  </div>
}
