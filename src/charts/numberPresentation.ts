import type { ChartTextTarget, FigureStyle } from '../types'
import { numberStyle } from './elementStyles'

type Dict=Record<string,unknown>
const dict=(value:unknown):Dict=>value&&typeof value==='object'&&!Array.isArray(value)?value as Dict:{}
function plotlyNumber(style:FigureStyle,target:ChartTextTarget):Dict{
  const own=numberStyle(style,target),n=typeof own.decimals==='number'?own.decimals:undefined
  if(n===undefined&&(!own.numberFormat||own.numberFormat==='auto'))return {}
  const d=n??2
  const format=own.numberFormat==='scientific'?'.'+d+'e':own.numberFormat==='thousands'?',.'+d+'f':'.'+d+'f'
  return {tickformat:format,...(own.numberFormat==='percent'?{ticksuffix:'%'}:{})}
}
export function formatPlotlyNumbers<T extends {data:unknown[];layout:unknown}>(payload:T,style:FigureStyle):T{
  const layout={...dict(payload.layout)}
  const axis=(value:unknown,target:ChartTextTarget)=>{
    const a=dict(value)
    if(a.type==='category'||a.type==='date'||Array.isArray(a.ticktext))return a
    return {...a,...plotlyNumber(style,target)}
  }
  for(const [key,value] of Object.entries(layout)){
    if(/^[xy]axis\d*$/.test(key))layout[key]=axis(value,key[0]==='x'?'xAxisTicks':'yAxisTicks')
    if(/^scene\d*$/.test(key)){
      const scene={...dict(value)}
      for(const dim of ['xaxis','yaxis','zaxis'])if(scene[dim])scene[dim]=axis(scene[dim],dim==='xaxis'?'xAxisTicks':'yAxisTicks')
      layout[key]=scene
    }
  }
  const data=payload.data.map(value=>{
    const t=dict(value),next={...t}
    if(t.colorbar)next.colorbar={...dict(t.colorbar),...plotlyNumber(style,'dataLabels')}
    if(t.contours&&t.type==='contour'){
      const format=plotlyNumber(style,'dataLabels').tickformat
      if(format)next.contours={...dict(t.contours),labelformat:format}
    }
    return next
  })
  return {...payload,layout,data} as T
}
