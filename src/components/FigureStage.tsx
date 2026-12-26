import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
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
import { isPaperTemplate } from '../data/templates'
import { isCartesianTemplate } from '../theme/presets'
import type { EvaluationResult } from '../engine/evaluate'
import type { FigureStyle, PaperStage, Sheet, TemplateId } from '../types'
import { downloadDataUrl } from '../data/csv'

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
}

function cmToPx(cm: number): number {
  return Math.round((cm / 2.54) * 96)
}

export const FigureStage = forwardRef<FigureHandle, Props>(function FigureStage(
  { templateId, sheet, stages, style, evaluation, winrate, sampleCount, compact },
  ref,
) {
  const hostRef = useRef<HTMLDivElement>(null)
  const chartRef = useRef<EChartsType | null>(null)
  const plotlyRef = useRef<HTMLDivElement>(null)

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
    if (!isCartesianTemplate(templateId)) return built
    return applyCartesianAxes(built, style, templateId === 'dual-axis')
  }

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
    const observer = new ResizeObserver(() => chart.resize())
    observer.observe(node)
    return () => {
      observer.disconnect()
      chart.dispose()
      chartRef.current = null
    }
    // option is rebuilt from the listed inputs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templateId, sheet, stages, style, evaluation, winrate, sampleCount])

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

  return (
    <div className="figure-frame chart-card" style={{ width, maxWidth: '100%' }}>
      {templateId === 'surface-3d' ? (
        <div ref={plotlyRef} style={{ width: '100%', height }} />
      ) : (
        <div ref={hostRef} style={{ width: '100%', height }} />
      )}
    </div>
  )
})
