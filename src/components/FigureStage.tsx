import { figureOption, figurePlotly, figureAxisTitles } from '../charts/figureContent'
import { axisTitlePatch, isAxisTitle, stripCartesianAxisTitles, stripPlotlyAxisTitles, withAxisObjects } from '../charts/axisTitles'
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import type { EChartsOption } from 'echarts'
import { echarts, type EChartsType } from '../charts/echartsSetup'
import { isScientificPlotly, scientificPayload } from '../charts/scientificPlotly'
import { figureAspect, figureRenderSize, fitFigureWidth } from '../charts/figureSizing'
import { scientificCamera } from '../charts/plotlyLayout'
import { moveTextAnchor } from '../charts/titleLayout'
import { syncMirroredAxes } from '../charts/axes'
import { dragTargetAt, hitChartText, isGraphicNode, legendRect, targetFromChartEvent, titleRect } from '../charts/chartHit'
import { resolveSeriesKey, visibleSeriesKeys } from '../charts/seriesPresentation'
import {
  TEXT_TARGET_LABEL,
  clearElementStyle,
  patchElementStyle,
} from '../charts/elementStyles'
import { defaultStyle, isPlotlyTemplate } from '../theme/presets'
import type { EvaluationResult } from '../engine/evaluate'
import type { ChartTextTarget, ElementTextStyle, FigureStyle, PaperStage, Sheet, TemplateId } from '../types'
import { downloadDataUrl } from '../data/csv'
import { TextFormatPopover } from './TextFormatPopover'
import { GraphicStylePopover } from './GraphicStylePopover'
import { CanvasObjectLayer } from './CanvasObjectLayer'
import { overlayPng, overlaySvg, overlaySvgUrl } from '../export/canvasObjectExport'

export type FigureHandle = {
  exportPng: (dpi: 300 | 600) => Promise<void>
  exportSvg: () => Promise<void>
  resetView: () => void
}

type Props = {
  templateId: TemplateId
  sheet: Sheet
  stages: PaperStage[]
  style: FigureStyle
  evaluation: EvaluationResult
  winrate: Record<string, Record<string, number>>
  sampleCount: number
  compact?: boolean
  fitViewport?: {width:number;height:number}
  onStyleChange?: (style: FigureStyle) => void
  selectedObject?: string
  onSelectObject?: (id:string) => void
}

export const FigureStage = forwardRef<FigureHandle, Props>(function FigureStage(
  { templateId, sheet, stages, style, evaluation, winrate, sampleCount, compact, fitViewport, onStyleChange, selectedObject, onSelectObject },
  ref,
) {
  const hostRef = useRef<HTMLDivElement>(null)
  const chartRef = useRef<EChartsType | null>(null)
  const plotlyRef = useRef<HTMLDivElement>(null)
  const styleRef = useRef(style)
  const changeRef = useRef(onStyleChange)
  const suppressClickRef = useRef(false)
  const legendDragRef = useRef<{
    pointerId: number
    startX: number
    startY: number
    originLeft: number
    originTop: number
    moved: boolean
  } | null>(null)
  const [legendHit, setLegendHit] = useState<{ left: number; top: number; width: number; height: number } | null>(null)
  const [legendDragging, setLegendDragging] = useState(false)
  const [formatSession, setFormatSession] = useState<{
    templateId: TemplateId
    kind: 'text' | 'graphic'
    target?: ChartTextTarget
    seriesKey?: string
    dataIndex?: number
    labelText?: string
    anchor: { x: number; y: number }
  } | null>(null)
  const [chartHost, setChartHost] = useState<HTMLDivElement | null>(null)
  const [dragPreview, setDragPreview] = useState<{ left: number; top: number; width: number; height: number } | null>(null)
  const [layoutSize, setLayoutSize] = useState({ width: 1120, height: 640 })
  const activeTarget = formatSession?.templateId === templateId && formatSession.kind === 'text' ? formatSession.target ?? null : null
  const graphicOpen = formatSession?.templateId === templateId && formatSession.kind === 'graphic'
  const anchor = formatSession?.anchor ?? { x: 24, y: 24 }

  const axisContext={evaluation,stages,winrate,sampleCount}
  const exportStyle=(size=figureRenderSize(style))=>withAxisObjects(style,figureAxisTitles(templateId,sheet,style,axisContext,size.width>0&&size.height>0?size:figureRenderSize(style)))
  const option = (size = layoutSize): EChartsOption => {
    const styled=stripCartesianAxisTitles(figureOption(templateId,sheet,style,{evaluation,stages,winrate,sampleCount},size))
    if (!formatSession) return styled
    const tooltip = styled.tooltip && typeof styled.tooltip === 'object' && !Array.isArray(styled.tooltip)
      ? styled.tooltip
      : {}
    return {
      ...styled,
      tooltip: { ...tooltip, show: false, triggerOn: 'none' },
    }
  }

  useEffect(() => {
    styleRef.current = style
    changeRef.current = onStyleChange
  }, [style, onStyleChange])

  const syncLegendHit = () => {
    const chart = chartRef.current
    const host = hostRef.current
    const frame = host?.closest('.figure-frame') as HTMLElement | null
    if (!chart || !host || !frame || styleRef.current.showLegend === false) {
      setLegendHit(null)
      return
    }
    const rect = legendRect(chart)
    if (!rect) {
      setLegendHit(null)
      return
    }
    const hostBox = host.getBoundingClientRect()
    const frameBox = frame.getBoundingClientRect()
    const scaleX = hostBox.width / Math.max(chart.getWidth(), 1)
    const scaleY = hostBox.height / Math.max(chart.getHeight(), 1)
    const pad = 8
    const width = (rect.width + pad * 2) * scaleX
    const height = (rect.height + pad * 2) * scaleY
    const rawLeft = hostBox.left - frameBox.left + (rect.x - pad) * scaleX
    const rawTop = hostBox.top - frameBox.top + (rect.y - pad) * scaleY
    const minLeft = hostBox.left - frameBox.left
    const minTop = hostBox.top - frameBox.top
    setLegendHit({
      left: Math.min(Math.max(rawLeft, minLeft), minLeft + hostBox.width - width),
      top: Math.min(Math.max(rawTop, minTop), minTop + hostBox.height - height),
      width,
      height,
    })
  }

  useEffect(() => {
    const chart = chartRef.current
    if (!chart) return
    chart.setOption({ tooltip: { show: !formatSession, triggerOn: formatSession ? 'none' : 'mousemove|click' } })
    if (formatSession) chart.dispatchAction({ type: 'hideTip' })
  }, [formatSession])

  // Dispose only when changing renderer/template, not on a title edit.
  useEffect(() => {
    if (!isPlotlyTemplate(templateId)) return
    const node=plotlyRef.current
    if (!node) return
    return () => { void import('plotly.js-dist-min').then(module=>module.default.purge(node)) }
  },[templateId])

  useEffect(() => {
    if (!isPlotlyTemplate(templateId)) return
    chartRef.current?.dispose()
    chartRef.current=null
    const node=plotlyRef.current
    if(!node)return
    let disposed=false
    let observer:ResizeObserver|undefined
    let detach=()=>{}
    setChartHost((node.closest('.figure-frame') as HTMLDivElement|null)??node)
    void import('plotly.js-dist-min').then(async module=>{
      if(disposed)return
      const Plotly=module.default
      const payload=stripPlotlyAxisTitles(figurePlotly(templateId,sheet,style))
      await Plotly.react(node,payload.data as never,{...payload.layout,uirevision:templateId} as never,{responsive:true,displaylogo:false,modeBarButtonsToRemove:['toImage']})
      if(disposed)return
      observer=new ResizeObserver(()=>{if(!disposed&&node.clientWidth&&node.clientHeight)void Plotly.Plots.resize(node)})
      observer.observe(node)
      type Session={kind:'title'|'legend';pointerId:number;x:number;y:number;left:number;top:number;width:number;height:number;moved:boolean}
      let drag:Session|null=null
      let frame=0
      const hit=(event:PointerEvent)=>{
        for(const [kind,selector] of [['title','.gtitle'],['legend','.legend']] as const){
          const element=node.querySelector(selector)
          const rect=element?.getBoundingClientRect()
          if(rect&&rect.width>0&&rect.height>0&&event.clientX>=rect.left-4&&event.clientX<=rect.right+4&&event.clientY>=rect.top-4&&event.clientY<=rect.bottom+4)return {kind,rect}
        }
        return null
      }
      const position=(event:PointerEvent,s:Session)=>{
        const box=node.getBoundingClientRect()
        return moveTextAnchor(s.left+(event.clientX-s.x)*100/Math.max(1,box.width),s.top+(event.clientY-s.y)*100/Math.max(1,box.height),s.width,s.height,box.width,box.height)
      }
      const stop=(event:PointerEvent)=>{event.preventDefault();event.stopImmediatePropagation()}
      const move=(event:PointerEvent)=>{
        if(!drag||event.pointerId!==drag.pointerId)return
        stop(event)
        if(!drag.moved&&Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<=4)return
        drag.moved=true
        node.style.cursor='grabbing'
        const pos=position(event,drag),kind=drag.kind
        cancelAnimationFrame(frame)
        frame=requestAnimationFrame(()=>{
          if(disposed||!drag)return
          void Plotly.relayout(node,{[kind+'.xref']:'container',[kind+'.yref']:'container',[kind+'.x']:pos.leftPct/100,[kind+'.y']:1-pos.topPct/100,[kind+'.xanchor']:'left',[kind+'.yanchor']:'top'} as never)
        })
      }
      const clear=()=>{
        cancelAnimationFrame(frame);frame=0;node.style.cursor=''
        window.removeEventListener('pointermove',move,true)
        window.removeEventListener('pointerup',up,true)
        window.removeEventListener('pointercancel',cancel,true)
      }
      const up=(event:PointerEvent)=>{
        if(!drag||event.pointerId!==drag.pointerId)return
        stop(event);const s=drag;drag=null;clear()
        if(!changeRef.current)return
        if(s.moved){
          const pos=position(event,s)
          changeRef.current({...styleRef.current,[s.kind==='title'?'titlePosition':'legendDrag']:pos})
        }else setFormatSession({templateId,kind:'text',target:s.kind,anchor:{x:event.clientX,y:event.clientY}})
      }
      const cancel=(event:PointerEvent)=>{
        if(!drag||event.pointerId!==drag.pointerId)return
        const kind=drag.kind;drag=null;clear()
        void Plotly.relayout(node,{[kind]:(payload.layout as Record<string,unknown>)[kind]} as never)
      }
      const down=(event:PointerEvent)=>{
        if(!changeRef.current||event.button!==0)return
        const found=hit(event)
        if(!found)return
        stop(event)
        const box=node.getBoundingClientRect()
        drag={kind:found.kind,pointerId:event.pointerId,x:event.clientX,y:event.clientY,left:100*(found.rect.left-box.left)/Math.max(1,box.width),top:100*(found.rect.top-box.top)/Math.max(1,box.height),width:found.rect.width,height:found.rect.height,moved:false}
        window.addEventListener('pointermove',move,true)
        window.addEventListener('pointerup',up,true)
        window.addEventListener('pointercancel',cancel,true)
      }
      const hover=(event:PointerEvent)=>{if(!drag&&changeRef.current)node.style.cursor=hit(event)?'grab':''}
      node.addEventListener('pointerdown',down,true)
      node.addEventListener('pointermove',hover)
      detach=()=>{drag=null;clear();node.removeEventListener('pointerdown',down,true);node.removeEventListener('pointermove',hover)}
    })
    return ()=>{disposed=true;observer?.disconnect();detach()}
  },[templateId,sheet,style])

  useEffect(() => {
    if (isPlotlyTemplate(templateId)) return

    const node = hostRef.current
    if (!node) return
    const chart = echarts.init(node, undefined, { renderer: 'canvas' })
    chartRef.current = chart
    const initialSize = { width: chart.getWidth(), height: chart.getHeight() }
    setLayoutSize(initialSize)
    chart.setOption({ ...option(initialSize), animation: false }, true)
      syncMirroredAxes(chart)
    if (formatSession) chart.dispatchAction({ type: 'hideTip' })
    const canvas = node.querySelector('canvas')
    if (canvas) canvas.style.touchAction = 'none'
    node.style.touchAction = 'none'
    const syncHit = () => syncLegendHit()
    chart.on('finished', syncHit)
    requestAnimationFrame(syncHit)

    const openTarget = (
      target: ChartTextTarget | null,
      clientX: number,
      clientY: number,
      extra?: { seriesKey?: string; dataIndex?: number; labelText?: string },
    ) => {
      if (!changeRef.current) return
      if (!target) {
        setFormatSession(null)
        return
      }
      if (target === 'dataLabels' && styleRef.current.showLabels === false) return
      if (target === 'significance' && styleRef.current.showSignificance === false) return
      setFormatSession({
        templateId,
        kind: 'text',
        target,
        seriesKey: extra?.seriesKey,
        dataIndex: extra?.dataIndex,
        labelText: extra?.labelText,
        anchor: { x: clientX, y: clientY },
      })
      chart.dispatchAction({ type: 'hideTip' })
    }

    const openGraphic = (clientX: number, clientY: number, seriesKey?: string) => {
      if (!changeRef.current) return
      setFormatSession({ templateId, kind: 'graphic', seriesKey, anchor: { x: clientX, y: clientY } })
      chart.dispatchAction({ type: 'hideTip' })
    }

    const pointerOf = (raw: unknown): { clientX: number; clientY: number; offsetX: number; offsetY: number } => {
      const event = raw as { clientX?: number; clientY?: number; offsetX?: number; offsetY?: number; event?: { clientX?: number; clientY?: number } }
      return {
        clientX: event.clientX ?? event.event?.clientX ?? 24,
        clientY: event.clientY ?? event.event?.clientY ?? 24,
        offsetX: event.offsetX ?? 0,
        offsetY: event.offsetY ?? 0,
      }
    }

    const onChartClick = (params: {
      componentType?: string
      targetType?: string
      componentIndex?: number
      seriesName?: string
      dataIndex?: number
      event?: { event?: unknown; offsetX?: number; offsetY?: number; target?: { type?: string; parent?: { type?: string }; style?: { text?: string } } }
    }) => {
      const native = pointerOf(params.event?.event ?? params.event)
      const offsetX = params.event?.offsetX ?? native.offsetX
      const offsetY = params.event?.offsetY ?? native.offsetY
      const boxed = dragTargetAt(chart, offsetX, offsetY)
      if (boxed) {
        openTarget(boxed, native.clientX, native.clientY)
        return
      }
      const target = targetFromChartEvent(params)
      if (!target) return
      openTarget(target, native.clientX, native.clientY, {
        seriesKey: resolveSeriesKey(styleRef.current, params.seriesName),
        dataIndex: params.dataIndex,
        labelText: String(params.event?.target?.style?.text ?? ''),
      })
    }

    const onZrClick = (event: { offsetX?: number; offsetY?: number; target?: { type?: string; parent?: { type?: string } }; event?: unknown }) => {
      const native = pointerOf(event)
      const boxed = dragTargetAt(chart, native.offsetX, native.offsetY)
      if (boxed) {
        openTarget(boxed, native.clientX, native.clientY)
        return
      }
      const fromZr = hitChartText(chart, native.offsetX, native.offsetY, event.target, styleRef.current.showLabels)
      if (fromZr) {
        openTarget(fromZr, native.clientX, native.clientY)
        return
      }
      if (isGraphicNode(event.target)) {
        openGraphic(native.clientX, native.clientY)
        return
      }
      openTarget(null, native.clientX, native.clientY)
    }

    const onZrMove = (event: { offsetX?: number; offsetY?: number; target?: { type?: string; parent?: { type?: string } } }) => {
      if (!changeRef.current) return
      if (dragTargetAt(chart, event.offsetX ?? 0, event.offsetY ?? 0)) {
        chart.getZr().setCursorStyle('grab')
        return
      }
      const target = hitChartText(chart, event.offsetX ?? 0, event.offsetY ?? 0, event.target, styleRef.current.showLabels)
      chart.getZr().setCursorStyle(target || isGraphicNode(event.target) ? 'pointer' : 'default')
    }

    let dragFrame = 0
    let drag: {
      kind: 'legend' | 'title'
      startX: number
      startY: number
      originLeft: number
      originTop: number
      width: number
      height: number
      moved: boolean
    } | null = null

    const clampPct = (value: number) => Math.min(92, Math.max(2, value))

    const applyDrag = (leftPct: number, topPct: number) => {
      if (!drag) return
      if (drag.kind === 'legend') {
        chart.setOption({
          legend: { left: `${leftPct}%`, top: `${topPct}%`, right: null, bottom: null },
        })
      } else {
        chart.setOption({
          title: { left: `${leftPct}%`, top: `${topPct}%`, right: null, bottom: null, textAlign: 'left' },
        })
      }
      const host = hostRef.current
      const frame = host?.parentElement
      if (!host || !frame) return
      const hostBox = host.getBoundingClientRect()
      const frameBox = frame.getBoundingClientRect()
      setDragPreview({
        left: hostBox.left - frameBox.left + (leftPct / 100) * chart.getWidth(),
        top: hostBox.top - frameBox.top + (topPct / 100) * chart.getHeight(),
        width: drag.width,
        height: drag.height,
      })
    }

    const onWindowMove = (event: MouseEvent) => {
      if (!drag) return
      const dx = event.clientX - drag.startX
      const dy = event.clientY - drag.startY
      if (!drag.moved && Math.hypot(dx, dy) <= 4) return
      drag.moved = true
      chart.getZr().setCursorStyle('grabbing')
      node.style.cursor = 'grabbing'
      const width = Math.max(chart.getWidth(), 1)
      const height = Math.max(chart.getHeight(), 1)
      const bounded=moveTextAnchor(drag.originLeft+(dx/width)*100,drag.originTop+(dy/height)*100,drag.width,drag.height,width,height)
      const leftPct=drag.kind==='title'?bounded.leftPct:clampPct(drag.originLeft+(dx/width)*100)
      const topPct=drag.kind==='title'?bounded.topPct:clampPct(drag.originTop+(dy/height)*100)
      if (dragFrame) cancelAnimationFrame(dragFrame)
      dragFrame = requestAnimationFrame(() => applyDrag(leftPct, topPct))
    }

    const onWindowUp = (event: MouseEvent) => {
      window.removeEventListener('mousemove', onWindowMove)
      window.removeEventListener('mouseup', onWindowUp)
      if (dragFrame) {
        cancelAnimationFrame(dragFrame)
        dragFrame = 0
      }
      const session = drag
      drag = null
      node.style.cursor = ''
      setDragPreview(null)
      if (!session?.moved || !changeRef.current) return
      suppressClickRef.current = true
      window.setTimeout(() => {
        suppressClickRef.current = false
      }, 80)
      const width = Math.max(chart.getWidth(), 1)
      const height = Math.max(chart.getHeight(), 1)
      const bounded=moveTextAnchor(session.originLeft+(event.clientX-session.startX)/width*100,session.originTop+(event.clientY-session.startY)/height*100,session.width,session.height,width,height)
      const leftPct=session.kind==='title'?bounded.leftPct:clampPct(session.originLeft+(event.clientX-session.startX)/width*100)
      const topPct=session.kind==='title'?bounded.topPct:clampPct(session.originTop+(event.clientY-session.startY)/height*100)
      const next = { ...styleRef.current }
      if (session.kind === 'legend') next.legendDrag = { leftPct, topPct }
      else next.titlePosition = { leftPct, topPct }
      changeRef.current(next)
    }

    const onZrDown = (event: { offsetX?: number; offsetY?: number; event?: { clientX?: number; clientY?: number } }) => {
      if (!changeRef.current) return
      const kind = dragTargetAt(chart, event.offsetX ?? 0, event.offsetY ?? 0)
      if (!kind) return
      const rect = kind === 'legend' ? legendRect(chart) : titleRect(chart)
      if (!rect) return
      const width = Math.max(chart.getWidth(), 1)
      const height = Math.max(chart.getHeight(), 1)
      drag = {
        kind,
        startX: event.event?.clientX ?? 0,
        startY: event.event?.clientY ?? 0,
        originLeft: (rect.x / width) * 100,
        originTop: (rect.y / height) * 100,
        width: rect.width,
        height: rect.height,
        moved: false,
      }
      window.addEventListener('mousemove', onWindowMove)
      window.addEventListener('mouseup', onWindowUp)
    }

    let chartHandled = false
    const onChartClickSafe = (params: unknown) => {
      if (suppressClickRef.current) {
        chartHandled = true
        return
      }
      const event = params as Parameters<typeof onChartClick>[0]
      const native = pointerOf(event.event?.event ?? event.event)
      const offsetX = event.event?.offsetX ?? native.offsetX
      const offsetY = event.event?.offsetY ?? native.offsetY
      const boxed = dragTargetAt(chart, offsetX, offsetY)
      if (boxed) {
        chartHandled = true
        openTarget(boxed, native.clientX, native.clientY)
        return
      }
      const target = targetFromChartEvent(event)
      if (target) {
        chartHandled = true
        onChartClick(event)
        return
      }
      if (event.componentType === 'series') {
        chartHandled = true
        openGraphic(native.clientX, native.clientY, resolveSeriesKey(styleRef.current, event.seriesName))
      }
    }
    const onZrClickSafe = (event: unknown) => {
      const zrEvent = event as Parameters<typeof onZrClick>[0]
      queueMicrotask(() => {
        if (suppressClickRef.current) {
          chartHandled = false
          return
        }
        if (chartHandled) {
          chartHandled = false
          return
        }
        onZrClick(zrEvent)
      })
    }

    chart.on('click', onChartClickSafe as never)
    chart.getZr().on('click', onZrClickSafe)
    chart.getZr().on('mousemove', onZrMove as never)
    chart.getZr().on('mousedown', onZrDown as never)

    const observer = new ResizeObserver(() => {
      chart.resize()
      const nextSize = { width: chart.getWidth(), height: chart.getHeight() }
      setLayoutSize(nextSize)
      chart.setOption({ ...option(nextSize), animation: false }, true)
      syncMirroredAxes(chart)
      syncLegendHit()
    })
    observer.observe(node)
    return () => {
      chart.off('click', onChartClickSafe as never)
      chart.off('finished', syncHit)
      chart.getZr().off('click', onZrClickSafe)
      chart.getZr().off('mousemove', onZrMove as never)
      chart.getZr().off('mousedown', onZrDown as never)
      window.removeEventListener('mousemove', onWindowMove)
      window.removeEventListener('mouseup', onWindowUp)
      if (dragFrame) cancelAnimationFrame(dragFrame)
      observer.disconnect()
      chart.dispose()
      chartRef.current = null
      setLegendHit(null)
    }
    // option is rebuilt from the listed inputs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templateId, sheet, stages, style, evaluation, winrate, sampleCount, formatSession])

  useImperativeHandle(ref, () => ({
    async exportPng(dpi) {
      const targetW = Math.round((style.widthCm / 2.54) * dpi)
      const {width: cssW,height: exportH}=figureRenderSize(style)
      if (isPlotlyTemplate(templateId) && plotlyRef.current) {
        const Plotly = (await import('plotly.js-dist-min')).default
        const url = await Plotly.toImage(plotlyRef.current, {
          format: 'png',
          width: cssW,
          height: exportH,
          scale: targetW/cssW,
        })
        downloadDataUrl(`xuehaiteng-${templateId}-${dpi}dpi.png`, await overlayPng(url,exportStyle({width:cssW,height:exportH})))
        return
      }
      const node = document.createElement('div')
      node.style.width = `${cssW}px`
      node.style.height = `${exportH}px`
      node.style.position = 'fixed'
      node.style.left = '-10000px'
      document.body.appendChild(node)
      const chart = echarts.init(node, undefined, { renderer: 'canvas' })
      chart.setOption({ ...option({ width: cssW, height: exportH }), animation: false }, true)
      syncMirroredAxes(chart)
      const url = chart.getDataURL({
        type: 'png',
        pixelRatio: targetW / cssW,
        backgroundColor: '#ffffff',
      })
      chart.dispose()
      node.remove()
      downloadDataUrl(`xuehaiteng-${templateId}-${dpi}dpi.png`, await overlayPng(url,exportStyle({width:cssW,height:exportH})))
    },
    async exportSvg() {
      const {width:cssW,height:cssH}=figureRenderSize(style)
      if (isPlotlyTemplate(templateId) && plotlyRef.current) {
        const Plotly = (await import('plotly.js-dist-min')).default
        const url = await Plotly.toImage(plotlyRef.current, { format: 'svg',width:cssW,height:cssH })
        downloadDataUrl(`xuehaiteng-${templateId}.svg`, await overlaySvgUrl(url,exportStyle({width:cssW,height:cssH})))
        return
      }
      const node = document.createElement('div')
      node.style.width = `${cssW}px`
      node.style.height = `${cssH}px`
      node.style.position = 'fixed'
      node.style.left = '-10000px'
      document.body.appendChild(node)
      const chart = echarts.init(node, undefined, { renderer: 'svg' })
      chart.setOption({ ...option({ width: cssW, height: cssH }), animation: false }, true)
      syncMirroredAxes(chart)
      const svg = node.querySelector('svg')
      const markup = svg ? new XMLSerializer().serializeToString(svg) : ''
      chart.dispose()
      node.remove()
      const blob = new Blob([overlaySvg(markup,exportStyle({width:cssW,height:cssH}))], { type: 'image/svg+xml;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      downloadDataUrl(`xuehaiteng-${templateId}.svg`, url)
      URL.revokeObjectURL(url)
    },
    resetView() {
      if (!isPlotlyTemplate(templateId) || !plotlyRef.current) return
      void import('plotly.js-dist-min').then((module) => {
        void module.default.relayout(plotlyRef.current!, {
          'scene.camera': scientificCamera(templateId),
        } as never)
      })
    },
  }))

  const ratio = figureAspect(style)
  const paperSize = figureRenderSize(style,Boolean(compact))
  const previewWidth=fitViewport?fitFigureWidth(style,fitViewport):paperSize.width
  const width = `min(100%, ${previewWidth}px)`
  const plotHostStyle = {position:'absolute' as const,inset:0,width:'100%',height:'100%'}

  const applyPatch = (patch: ElementTextStyle) => {
    if (!activeTarget || !onStyleChange) return
    onStyleChange(patchElementStyle(style, activeTarget, patch))
  }

  const applyText = (text: string) => {
    if (!activeTarget || !onStyleChange) return
    const next = { ...style }
    if (activeTarget === 'title') {
      next.title = text
      next.showTitle = true
    }
    if (activeTarget === 'xAxisName') {
      next.xlabel = text
      next.showXAxisName = true
    }
    if (activeTarget === 'yAxisName') {
      next.ylabel = text
      next.showYAxisName = true
    }
    onStyleChange(patchElementStyle(next, activeTarget, { text }))
  }

  const resetTarget = () => {
    if (!activeTarget || !onStyleChange) return
    const defaults = defaultStyle(templateId)
    const next = clearElementStyle(style, activeTarget)
    if (activeTarget === 'title') {
      next.title = defaults.title
      next.subtitle = defaults.subtitle
      next.showTitle = true
      delete next.titlePosition
      delete next.titleOrient
    }
    if (activeTarget === 'legend') {
      delete next.legendDrag
      delete next.legendOrient
      next.showLegend = defaults.showLegend
      next.legendPosition = defaults.legendPosition
      next.legendItemGap = 14
      next.legendItemSize = 12
      next.legendBox = false
      next.seriesLabels = {}
    }
    if (activeTarget === 'xAxisName') {
      next.xlabel = defaults.xlabel
      next.showXAxisName = true
    }
    if (activeTarget === 'yAxisName') {
      next.ylabel = defaults.ylabel
      next.showYAxisName = true
    }
    if (activeTarget === 'xAxisTicks') next.showXTicks = true
    if (activeTarget === 'yAxisTicks') next.showYTicks = true
    if (activeTarget === 'dataLabels') {
      next.showLabels = defaults.showLabels
      next.showDataLabels = defaults.showLabels
      next.dataLabelOverrides = {}
    }
    if (activeTarget === 'significance') {
      next.showSignificance = true
      next.significanceLabels = {}
    }
    onStyleChange(next)
  }

  const deleteTarget = () => {
    if (!activeTarget || !onStyleChange) return
    const next = { ...style }
    if (activeTarget === 'title') next.showTitle = false
    if (activeTarget === 'xAxisName') next.showXAxisName = false
    if (activeTarget === 'yAxisName') next.showYAxisName = false
    if (activeTarget === 'legend') {
      next.showLegend = false
      delete next.legendDrag
    }
    if (activeTarget === 'dataLabels') {
      next.showLabels = false
      next.showDataLabels = false
    }
    if (activeTarget === 'significance') next.showSignificance = false
    if (activeTarget === 'xAxisTicks') next.showXTicks = false
    if (activeTarget === 'yAxisTicks') next.showYTicks = false
    onStyleChange(next)
    setFormatSession(null)
  }

  const seriesKeys=isScientificPlotly(templateId)?[...new Set(scientificPayload(templateId,sheet,{...style,seriesLabels:{}}).data.flatMap(trace=>typeof trace.name==='string'?[trace.name]:[]))]:isPlotlyTemplate(templateId)?[]:visibleSeriesKeys(option(),style)
  const seriesItems = seriesKeys.map((key) => ({
    key,
    label: style.seriesLabels?.[key] || key,
  }))

  const resetPosition = () => {
    if (!activeTarget || !onStyleChange) return
    const next = { ...style }
    if (activeTarget === 'title') delete next.titlePosition
    if (activeTarget === 'legend') delete next.legendDrag
    onStyleChange(next)
  }

  return (
    <div
      className="figure-frame chart-card"
      style={{ width, maxWidth: '100%' }}
      data-chart-host="true"
      data-format-open={formatSession ? 'true' : 'false'}
    >
      {(activeTarget || graphicOpen) && (
        <div className="chart-target-badge" data-testid="chart-target-badge">
          正在调整：{activeTarget ? TEXT_TARGET_LABEL[activeTarget] : '图形样式'}
        </div>
      )}
      <div style={{position:'relative',width:'100%',aspectRatio:ratio}}>
      {isPlotlyTemplate(templateId) ? (
        <div ref={plotlyRef} style={plotHostStyle} />
      ) : (
        <div
          ref={(node) => {
            hostRef.current = node
            if (node) setChartHost((node.closest('.figure-frame') as HTMLDivElement | null) ?? node)
          }}
          className="chart-canvas-host"
          style={plotHostStyle}
        />
      )}
      <CanvasObjectLayer style={exportStyle(isPlotlyTemplate(templateId)?figureRenderSize(style):layoutSize)} selected={selectedObject} onSelect={onSelectObject} onChange={onStyleChange?next=>{
        // Selection updates can be batched; compare all generated labels against
        // their initial values and persist only changed axes, never derived copies.
        const original=exportStyle(isPlotlyTemplate(templateId)?figureRenderSize(style):layoutSize).canvasObjects??[]
        let updated:FigureStyle={...style,canvasObjects:(next.canvasObjects??[]).filter(o=>!isAxisTitle(o.id))}
        for(const o of next.canvasObjects??[]){if(!isAxisTitle(o.id))continue;const old=original.find(a=>a.id===o.id);if(old&&(o.x!==old.x||o.y!==old.y||o.fontSize!==old.fontSize))updated=axisTitlePatch(updated,o.id,{x:o.x,y:o.y,fontSize:o.fontSize})}
        onStyleChange(updated)
      }:undefined}/>
      </div>
      {legendHit && !isPlotlyTemplate(templateId) && onStyleChange && (
        <div
          className={`legend-hit-overlay${legendDragging ? ' is-dragging' : ''}`}
          data-testid="legend-hit-overlay"
          style={{
            left: legendHit.left,
            top: legendHit.top,
            width: legendHit.width,
            height: legendHit.height,
          }}
          onPointerDown={(event) => {
            if (event.button !== 0) return
            const chart = chartRef.current
            const rect = chart ? legendRect(chart) : null
            if (!chart || !rect) return
            event.preventDefault()
            event.stopPropagation()
            event.currentTarget.setPointerCapture(event.pointerId)
            const width = Math.max(chart.getWidth(), 1)
            const height = Math.max(chart.getHeight(), 1)
            legendDragRef.current = {
              pointerId: event.pointerId,
              startX: event.clientX,
              startY: event.clientY,
              originLeft: (rect.x / width) * 100,
              originTop: (rect.y / height) * 100,
              moved: false,
            }
            const onMove = (moveEvent: PointerEvent) => {
              const drag = legendDragRef.current
              const live = chartRef.current
              if (!drag || !live || moveEvent.pointerId !== drag.pointerId) return
              const dx = moveEvent.clientX - drag.startX
              const dy = moveEvent.clientY - drag.startY
              if (!drag.moved && Math.hypot(dx, dy) <= 4) return
              drag.moved = true
              setLegendDragging(true)
              const leftPct = Math.min(92, Math.max(2, drag.originLeft + (dx / Math.max(live.getWidth(), 1)) * 100))
              const topPct = Math.min(92, Math.max(2, drag.originTop + (dy / Math.max(live.getHeight(), 1)) * 100))
              live.setOption({
                legend: { left: `${leftPct}%`, top: `${topPct}%`, right: null, bottom: null },
              })
              syncLegendHit()
            }
            const onUp = (upEvent: PointerEvent) => {
              if (legendDragRef.current && upEvent.pointerId !== legendDragRef.current.pointerId) return
              window.removeEventListener('pointermove', onMove)
              window.removeEventListener('pointerup', onUp)
              window.removeEventListener('pointercancel', onUp)
              const drag = legendDragRef.current
              legendDragRef.current = null
              setLegendDragging(false)
              if (!drag) return
              if (!drag.moved) {
                setFormatSession({
                  templateId,
                  kind: 'text',
                  target: 'legend',
                  anchor: { x: upEvent.clientX, y: upEvent.clientY },
                })
                chartRef.current?.dispatchAction({ type: 'hideTip' })
                return
              }
              suppressClickRef.current = true
              window.setTimeout(() => {
                suppressClickRef.current = false
              }, 80)
              const live = chartRef.current
              if (!live || !changeRef.current) return
              const leftPct = Math.min(92, Math.max(2, drag.originLeft + ((upEvent.clientX - drag.startX) / Math.max(live.getWidth(), 1)) * 100))
              const topPct = Math.min(92, Math.max(2, drag.originTop + ((upEvent.clientY - drag.startY) / Math.max(live.getHeight(), 1)) * 100))
              changeRef.current({ ...styleRef.current, legendDrag: { leftPct, topPct } })
            }
            window.addEventListener('pointermove', onMove)
            window.addEventListener('pointerup', onUp)
            window.addEventListener('pointercancel', onUp)
          }}
        />
      )}
      {dragPreview && (
        <div
          className="chart-drag-preview"
          data-testid="chart-drag-preview"
          style={{
            left: dragPreview.left,
            top: dragPreview.top,
            width: dragPreview.width,
            height: dragPreview.height,
          }}
        />
      )}
      {activeTarget && onStyleChange && (
        <TextFormatPopover
          target={activeTarget}
          style={style}
          anchor={anchor}
          chartHost={chartHost}
          seriesItems={seriesItems}
          dataIndex={formatSession?.dataIndex}
          seriesKey={formatSession?.seriesKey}
          categoryLabel={formatSession?.dataIndex !== undefined ? sheet.rows[formatSession.dataIndex]?.[0] : undefined}
          defaultSignificance={formatSession?.dataIndex !== undefined ? sheet.rows[formatSession.dataIndex]?.[5] : undefined}
          defaultDataLabel={formatSession?.labelText}
          onChange={applyPatch}
          onTextChange={applyText}
          onSeriesLabel={(key, label) => onStyleChange({ ...style, seriesLabels: { ...(style.seriesLabels ?? {}), [key]: label } })}
          onSignificanceLabel={(index, label) => onStyleChange({ ...style, significanceLabels: { ...(style.significanceLabels ?? {}), [String(index)]: label } })}
          onDataLabel={(key, label) => onStyleChange({ ...style, dataLabelOverrides: { ...(style.dataLabelOverrides ?? {}), [key]: label } })}
          onDelete={deleteTarget}
          onReset={resetTarget}
          onResetPosition={activeTarget === 'title' || activeTarget === 'legend' ? resetPosition : undefined}
          canResetPosition={
            (activeTarget === 'title' && Boolean(style.titlePosition)) ||
            (activeTarget === 'legend' && Boolean(style.legendDrag))
          }
          onStyleChange={onStyleChange}
          onClose={() => setFormatSession(null)}
        />
      )}
      {graphicOpen && onStyleChange && (
        <GraphicStylePopover
          style={style}
          anchor={anchor}
          chartHost={chartHost}
          seriesKey={formatSession?.seriesKey}
          seriesLabel={formatSession?.seriesKey ? (style.seriesLabels?.[formatSession.seriesKey] || formatSession.seriesKey) : ''}
          canDeleteSeries={Boolean(formatSession?.seriesKey) && seriesItems.length > 1}
          onSeriesLabel={(key, label) => onStyleChange({ ...style, seriesLabels: { ...(style.seriesLabels ?? {}), [key]: label } })}
          onSeriesColor={(key, color) => onStyleChange({ ...style, seriesColors: { ...(style.seriesColors ?? {}), [key]: color } })}
          onDeleteSeries={(key) => {
            if (seriesItems.length <= 1) return
            onStyleChange({ ...style, hiddenSeries: [...new Set([...(style.hiddenSeries ?? []), key])] })
            setFormatSession(null)
          }}
          onChange={onStyleChange}
          onClose={() => setFormatSession(null)}
        />
      )}
    </div>
  )
})
