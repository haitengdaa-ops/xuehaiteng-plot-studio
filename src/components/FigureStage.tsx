import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import type { EChartsOption } from 'echarts'
import { echarts, type EChartsType } from '../charts/echartsSetup'
import { buildOption, buildSurfacePayload } from '../charts/buildOption'
import {
  buildCriticWeightOption,
  buildMcWinrateOption,
  buildPaperHeatmapOption,
  buildStageDecayOption,
} from '../charts/paperOptions'
import { applyCartesianAxes } from '../charts/axes'
import { hitChartText, isGraphicNode, targetFromChartEvent } from '../charts/chartHit'
import { applyGraphicStyles } from '../charts/graphicStyles'
import {
  TEXT_TARGET_LABEL,
  applyElementStyles,
  clearElementStyle,
  patchElementStyle,
} from '../charts/elementStyles'
import { isPaperTemplate } from '../data/templates'
import { defaultStyle, isCartesianTemplate } from '../theme/presets'
import type { EvaluationResult } from '../engine/evaluate'
import type { ChartTextTarget, ElementTextStyle, FigureStyle, PaperStage, Sheet, TemplateId } from '../types'
import { downloadDataUrl } from '../data/csv'
import { TextFormatPopover } from './TextFormatPopover'
import { GraphicStylePopover } from './GraphicStylePopover'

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
  onStyleChange?: (style: FigureStyle) => void
}

function cmToPx(cm: number): number {
  return Math.round((cm / 2.54) * 96)
}

export const FigureStage = forwardRef<FigureHandle, Props>(function FigureStage(
  { templateId, sheet, stages, style, evaluation, winrate, sampleCount, compact, onStyleChange },
  ref,
) {
  const hostRef = useRef<HTMLDivElement>(null)
  const chartRef = useRef<EChartsType | null>(null)
  const plotlyRef = useRef<HTMLDivElement>(null)
  const styleRef = useRef(style)
  const changeRef = useRef(onStyleChange)
  const [formatSession, setFormatSession] = useState<{
    templateId: TemplateId
    kind: 'text' | 'graphic'
    target?: ChartTextTarget
    anchor: { x: number; y: number }
  } | null>(null)
  const [chartHost, setChartHost] = useState<HTMLDivElement | null>(null)
  const activeTarget = formatSession?.templateId === templateId && formatSession.kind === 'text' ? formatSession.target ?? null : null
  const graphicOpen = formatSession?.templateId === templateId && formatSession.kind === 'graphic'
  const anchor = formatSession?.anchor ?? { x: 24, y: 24 }

  const option = (): EChartsOption => {
    const built =
      templateId === 'e-critic-heatmap'
        ? buildPaperHeatmapOption(evaluation, stages, style)
        : templateId === 'stage-mean-decay'
          ? buildStageDecayOption(evaluation, stages, style)
          : templateId === 'critic-weights'
            ? buildCriticWeightOption(evaluation, style)
            : templateId === 'mc-winrate'
              ? buildMcWinrateOption(evaluation, winrate, style, sampleCount)
              : buildOption(templateId, sheet, style)
    const withAxes = isCartesianTemplate(templateId)
      ? applyCartesianAxes(built, style, templateId === 'dual-axis')
      : built
    const styled = applyGraphicStyles(applyElementStyles(withAxes, style), style)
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

  useEffect(() => {
    const chart = chartRef.current
    if (!chart) return
    chart.setOption({ tooltip: { show: !formatSession, triggerOn: formatSession ? 'none' : 'mousemove|click' } })
    if (formatSession) chart.dispatchAction({ type: 'hideTip' })
  }, [formatSession])

  useEffect(() => {
    if (templateId === 'surface-3d') {
      chartRef.current?.dispose()
      chartRef.current = null
      const node = plotlyRef.current
      if (!node) return
      let disposed = false
      void import('plotly.js-dist-min').then((module) => {
        if (disposed) return
        const Plotly = module.default
        const payload = buildSurfacePayload(sheet, style)
        void Plotly.react(node, payload.data as never, payload.layout as never, {
          responsive: true,
          displaylogo: false,
          modeBarButtonsToRemove: ['toImage'],
        })
      })
      return () => {
        disposed = true
        void import('plotly.js-dist-min').then((module) => {
          module.default.purge(node)
        })
      }
    }

    const node = hostRef.current
    if (!node) return
    const chart = echarts.init(node, undefined, { renderer: 'canvas' })
    chartRef.current = chart
    chart.setOption({ ...option(), animation: false }, true)
    if (formatSession) chart.dispatchAction({ type: 'hideTip' })

    const openTarget = (target: ChartTextTarget | null, clientX: number, clientY: number) => {
      if (!changeRef.current) return
      if (!target) {
        setFormatSession(null)
        return
      }
      if (target === 'dataLabels' && !styleRef.current.showLabels) return
      setFormatSession({ templateId, kind: 'text', target, anchor: { x: clientX, y: clientY } })
      chart.dispatchAction({ type: 'hideTip' })
    }

    const openGraphic = (clientX: number, clientY: number) => {
      if (!changeRef.current) return
      setFormatSession({ templateId, kind: 'graphic', anchor: { x: clientX, y: clientY } })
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
      event?: { event?: unknown; target?: { type?: string; parent?: { type?: string } } }
    }) => {
      const native = pointerOf(params.event?.event ?? params.event)
      const target = targetFromChartEvent(params)
      if (!target) return
      openTarget(target, native.clientX, native.clientY)
    }

    const onZrClick = (event: { offsetX?: number; offsetY?: number; target?: { type?: string; parent?: { type?: string } }; event?: unknown }) => {
      const native = pointerOf(event)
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
      const target = hitChartText(chart, event.offsetX ?? 0, event.offsetY ?? 0, event.target, styleRef.current.showLabels)
      chart.getZr().setCursorStyle(target || isGraphicNode(event.target) ? 'pointer' : 'default')
    }

    let chartHandled = false
    const onChartClickSafe = (params: unknown) => {
      const event = params as Parameters<typeof onChartClick>[0]
      const target = targetFromChartEvent(event)
      if (target) {
        chartHandled = true
        onChartClick(event)
        return
      }
      if (event.componentType === 'series') {
        chartHandled = true
        const native = pointerOf(event.event?.event ?? event.event)
        openGraphic(native.clientX, native.clientY)
      }
    }
    const onZrClickSafe = (event: unknown) => {
      const zrEvent = event as Parameters<typeof onZrClick>[0]
      queueMicrotask(() => {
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

    const observer = new ResizeObserver(() => chart.resize())
    observer.observe(node)
    return () => {
      chart.off('click', onChartClickSafe as never)
      chart.getZr().off('click', onZrClickSafe)
      chart.getZr().off('mousemove', onZrMove as never)
      observer.disconnect()
      chart.dispose()
      chartRef.current = null
    }
    // option is rebuilt from the listed inputs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templateId, sheet, stages, style, evaluation, winrate, sampleCount, formatSession])

  useImperativeHandle(ref, () => ({
    async exportPng(dpi) {
      const targetW = Math.round((style.widthCm / 2.54) * dpi)
      const targetH = Math.round((style.heightCm / 2.54) * dpi)
      if (templateId === 'surface-3d' && plotlyRef.current) {
        const Plotly = (await import('plotly.js-dist-min')).default
        const url = await Plotly.toImage(plotlyRef.current, {
          format: 'png',
          width: targetW,
          height: targetH,
          scale: 1,
        })
        downloadDataUrl(`xuehaiteng-${templateId}-${dpi}dpi.png`, url)
        return
      }
      const cssW = Math.max(cmToPx(style.widthCm), 1120)
      const cssH = Math.round(cssW * (style.heightCm / style.widthCm))
      const node = document.createElement('div')
      node.style.width = `${cssW}px`
      node.style.height = `${Math.max(cssH, 640)}px`
      node.style.position = 'fixed'
      node.style.left = '-10000px'
      document.body.appendChild(node)
      const chart = echarts.init(node, undefined, { renderer: 'canvas' })
      chart.setOption({ ...option(), animation: false }, true)
      const url = chart.getDataURL({
        type: 'png',
        pixelRatio: targetW / cssW,
        backgroundColor: '#ffffff',
      })
      chart.dispose()
      node.remove()
      downloadDataUrl(`xuehaiteng-${templateId}-${dpi}dpi.png`, url)
    },
    async exportSvg() {
      if (templateId === 'surface-3d' && plotlyRef.current) {
        const Plotly = (await import('plotly.js-dist-min')).default
        const url = await Plotly.toImage(plotlyRef.current, { format: 'svg' })
        downloadDataUrl(`xuehaiteng-${templateId}.svg`, url)
        return
      }
      const cssW = Math.max(cmToPx(style.widthCm), 1120)
      const cssH = Math.max(Math.round(cssW * (style.heightCm / style.widthCm)), 640)
      const node = document.createElement('div')
      node.style.width = `${cssW}px`
      node.style.height = `${cssH}px`
      node.style.position = 'fixed'
      node.style.left = '-10000px'
      document.body.appendChild(node)
      const chart = echarts.init(node, undefined, { renderer: 'svg' })
      chart.setOption({ ...option(), animation: false }, true)
      const svg = node.querySelector('svg')
      const markup = svg ? new XMLSerializer().serializeToString(svg) : ''
      chart.dispose()
      node.remove()
      const blob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      downloadDataUrl(`xuehaiteng-${templateId}.svg`, url)
      URL.revokeObjectURL(url)
    },
    resetView() {
      if (templateId !== 'surface-3d' || !plotlyRef.current) return
      void import('plotly.js-dist-min').then((module) => {
        void module.default.relayout(plotlyRef.current!, {
          'scene.camera': { eye: { x: 1.5, y: 1.4, z: 1.1 } },
        } as never)
      })
    },
  }))

  const paper = isPaperTemplate(templateId)
  const width = '100%'
  const height = compact
    ? 220
    : paper
      ? `${Math.max(Math.round(760 * (style.heightCm / style.widthCm)), 520)}px`
      : `${Math.max(Math.round(720 * (style.heightCm / style.widthCm)), 460)}px`

  const applyPatch = (patch: ElementTextStyle) => {
    if (!activeTarget || !onStyleChange) return
    onStyleChange(patchElementStyle(style, activeTarget, patch))
  }

  const applyText = (text: string) => {
    if (!activeTarget || !onStyleChange) return
    const next = { ...style }
    if (activeTarget === 'title') next.title = text
    if (activeTarget === 'xAxisName') next.xlabel = text
    if (activeTarget === 'yAxisName') next.ylabel = text
    onStyleChange(patchElementStyle(next, activeTarget, { text }))
  }

  const resetTarget = () => {
    if (!activeTarget || !onStyleChange) return
    const defaults = defaultStyle(templateId)
    const next = clearElementStyle(style, activeTarget)
    if (activeTarget === 'title') next.title = defaults.title
    if (activeTarget === 'xAxisName') next.xlabel = defaults.xlabel
    if (activeTarget === 'yAxisName') next.ylabel = defaults.ylabel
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
      {templateId === 'surface-3d' ? (
        <div ref={plotlyRef} style={{ width: '100%', height }} />
      ) : (
        <div
          ref={(node) => {
            hostRef.current = node
            if (node) setChartHost(node)
          }}
          className="chart-canvas-host"
          style={{ width: '100%', height }}
        />
      )}
      {activeTarget && onStyleChange && (
        <TextFormatPopover
          target={activeTarget}
          style={style}
          anchor={anchor}
          chartHost={chartHost}
          onChange={applyPatch}
          onTextChange={applyText}
          onReset={resetTarget}
          onClose={() => setFormatSession(null)}
        />
      )}
      {graphicOpen && onStyleChange && (
        <GraphicStylePopover
          style={style}
          anchor={anchor}
          chartHost={chartHost}
          onChange={onStyleChange}
          onClose={() => setFormatSession(null)}
        />
      )}
    </div>
  )
})
