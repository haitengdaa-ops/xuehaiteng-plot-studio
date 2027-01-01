import type { EChartsOption } from 'echarts'
import type { AxisSide, FigureStyle } from '../types'
import { normalizeStyle, resolveAxisTicks } from '../theme/presets'

type AxisLike = Record<string, unknown>
function asAxes(value: unknown): AxisLike[] {
  return !value ? [] : (Array.isArray(value) ? value : [value]) as AxisLike[]
}
function suppressed(axis: AxisLike): boolean {
  return axis.show === false || ((axis.axisLabel as AxisLike | undefined)?.show === false && (axis.axisTick as AxisLike | undefined)?.show === false)
}
function decorateAxis(axis: AxisLike, style: FigureStyle, side: AxisSide): AxisLike {
  const ticks = resolveAxisTicks(style, side)
  const spineOn = style.spines[side] && !suppressed(axis)
  const inside = ticks.major === 'none' ? ticks.minor !== 'out' : ticks.major === 'in'
  const next: AxisLike = {
    ...axis, position: side,
    axisLine: { ...((axis.axisLine as object) ?? {}), show: spineOn, onZero: false,
      lineStyle: { color: '#2B2B2B', width: style.axisLineWidth } },
    axisTick: { ...((axis.axisTick as object) ?? {}), show: spineOn && ticks.major !== 'none', inside,
      lineStyle: { color: '#2B2B2B', width: Math.max(.6, style.axisLineWidth*.8) } },
  }
  if (axis.type === 'value' || axis.type === 'log') {
    // ECharts applies the same direction to both tick levels. A signed length
    // reverses the minor mark when its chosen direction differs.
    next.minorTick = { show: spineOn && ticks.minor !== 'none', splitNumber: ticks.split,
      length: inside === (ticks.minor !== 'out') ? 3 : -3,
      lineStyle: { color: '#2B2B2B', width: Math.max(.6,style.axisLineWidth*.7) } }
  }
  return next
}
const mirrorId = (dimension: 'x'|'y', index: number) => '__axis_mirror_'+dimension+'_'+index
function oppositeAxis(axis: AxisLike, style: FigureStyle, side: 'top'|'right', dimension: 'x'|'y', index: number): AxisLike {
  return decorateAxis({
    id: mirrorId(dimension,index), type: axis.type, data: axis.data, min: axis.min, max: axis.max,
    inverse: axis.inverse, boundaryGap: axis.boundaryGap, scale: axis.scale, logBase: axis.logBase,
    interval: axis.interval, splitNumber: axis.splitNumber, gridIndex: axis.gridIndex ?? 0,
    name: '', axisLabel: { show:false }, splitLine: {show:false}, splitArea:{show:false},
    axisPointer: {show:false},
  },style,side)
}
export function applyCartesianAxes(option: EChartsOption, rawStyle: FigureStyle, dualY = false): EChartsOption {
  const style = normalizeStyle(rawStyle)
  const xAxes = asAxes(option.xAxis), yAxes = asAxes(option.yAxis)
  if (!xAxes.length || !yAxes.length) return option
  const sideOf = (axis: AxisLike, dimension: 'x'|'y', index: number): AxisSide =>
    dimension === 'x' ? (axis.position === 'top' ? 'top' : 'bottom')
      : (axis.position === 'right' || (dualY && index === 1) ? 'right' : 'left')
  // Keep the original axis indices and grid ownership, including dual Y.
  const nextX=xAxes.map((axis,i)=>decorateAxis(axis,style,sideOf(axis,'x',i)))
  const nextY=yAxes.map((axis,i)=>decorateAxis(axis,style,sideOf(axis,'y',i)))
  const addMirrors=(original: AxisLike[], next: AxisLike[], dimension:'x'|'y', primary: AxisSide, opposite:'top'|'right')=>{
    if(!style.spines[opposite])return
    original.forEach((axis,i)=>{
      const grid=axis.gridIndex??0
      if(suppressed(axis)||sideOf(axis,dimension,i)!==primary)return
      if(next.some(a=>(a.gridIndex??0)===grid&&a.position===opposite))return
      next.push(oppositeAxis(axis,style,opposite,dimension,i))
    })
  }
  addMirrors(xAxes,nextX,'x','bottom','top')
  addMirrors(yAxes,nextY,'y','left','right')
  return {...option,xAxis:nextX.length===1?nextX[0]:nextX,yAxis:nextY.length===1?nextY[0]:nextY} as EChartsOption
}
// Synchronize a data-free mirror with the actual primary scale after layout.
type ScaleLike={getExtent:()=>number[];getTicks:()=>{value:number}[];isBlank?:()=>boolean;getInterval?:()=>number}
type ModelLike={getComponent:(kind:string,index:number)=>{axis?:{scale?:ScaleLike}}|undefined}
export function syncMirroredAxes(chart: unknown): void {
  const api=chart as {getOption:()=>unknown;getModel:()=>ModelLike;setOption:(option:EChartsOption)=>void}
  const option=api.getOption() as {xAxis?:unknown;yAxis?:unknown}
  const updates:Record<string,AxisLike[]>={}
  for(const dim of ['x','y'] as const){
    const key=dim+'Axis' as 'xAxis'|'yAxis'
    const axes=asAxes(option[key]), patches:AxisLike[]=[]
    for(const axis of axes){
      const match=typeof axis.id==='string'?new RegExp('^__axis_mirror_'+dim+'_(\\d+)$').exec(axis.id):null
      if(!match||axis.type==='category')continue
      const scale=api.getModel().getComponent(key,Number(match[1]))?.axis?.scale
      if(!scale||scale.isBlank?.())continue
      const [min,max]=scale.getExtent()
      if(!Number.isFinite(min)||!Number.isFinite(max)||min>=max)continue
      const values=scale.getTicks().map(t=>t.value).filter(Number.isFinite)
      const interval=axis.type==='value'?scale.getInterval?.():undefined
      patches.push({id:axis.id,min,max, ...(typeof interval==='number'&&Number.isFinite(interval)&&interval>0?{interval}:{}),
        axisTick:{...(axis.axisTick as object),customValues:values}})
    }
    if(patches.length)updates[key]=patches
  }
  if(Object.keys(updates).length)api.setOption(updates as EChartsOption)
}
