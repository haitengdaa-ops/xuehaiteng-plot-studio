import { useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { FigureStage } from '../../src/components/FigureStage'
import { AxisTitlesPanel } from '../../src/components/AxisTitlesPanel'
import { TEMPLATES,defaultSheet } from '../../src/data/templates'
import { PAPER_STAGES,PRESET_WINRATE } from '../../src/data/paper'
import { evaluatePaper } from '../../src/engine/evaluate'
import { defaultStyle } from '../../src/theme/presets'
import { figureAxisTitles } from '../../src/charts/figureContent'
import type { TemplateId } from '../../src/types'
import '../../src/index.css'

const evaluation=evaluatePaper(PAPER_STAGES)
const context={evaluation,stages:PAPER_STAGES,winrate:PRESET_WINRATE,sampleCount:20000}
function Fixture(){
 const [id,setId]=useState<TemplateId>('spectral-waterfall-3d')
 const [style,setStyle]=useState(()=>defaultStyle(id))
 const [selected,setSelected]=useState('')
 const sheet=useMemo(()=>defaultSheet(id),[id])
 const titles=useMemo(()=>figureAxisTitles(id,sheet,style,context),[id,sheet,style])
 return <main style={{display:'grid',gridTemplateColumns:'740px 300px',gap:16,padding:12,alignItems:'start'}}>
  <div>
    <select data-testid="fixture-template" value={id} onChange={e=>{const next=e.target.value as TemplateId;setId(next);setStyle(defaultStyle(next));setSelected('')}}>{TEMPLATES.map(t=><option key={t.id} value={t.id}>{t.id}</option>)}</select>
    <div style={{width:720,height:600,marginTop:12,display:'flex',justifyContent:'center',alignItems:'center'}}>
      <FigureStage key={id} templateId={id} sheet={sheet} style={style} stages={PAPER_STAGES} evaluation={evaluation} winrate={PRESET_WINRATE} sampleCount={20000} fitViewport={{width:720,height:600}} onStyleChange={setStyle} selectedObject={selected} onSelectObject={setSelected}/>
    </div>
  </div>
  <div><AxisTitlesPanel titles={titles} style={style} selected={selected} onSelect={setSelected} onChange={setStyle}/></div>
  <output data-testid="fixture-overrides" style={{display:'none'}}>{JSON.stringify(style.axisTitleOverrides??{})}</output>
  <output data-testid="fixture-titles" style={{display:'none'}}>{JSON.stringify(titles.map(t=>({id:t.id,text:t.text,x:t.x,y:t.y})))}</output>
 </main>
}
createRoot(document.getElementById('root')!).render(<Fixture/>)
