import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { GRAPHIC_STYLE_DEFAULTS } from '../charts/graphicStyles'
import type { FigureStyle } from '../types'

type Props = {
  style: FigureStyle
  anchor: { x: number; y: number }
  chartHost?: HTMLElement | null
  seriesKey?: string
  seriesLabel?: string
  canDeleteSeries?: boolean
  onSeriesLabel?: (key: string, label: string) => void
  onSeriesColor?: (key: string, color: string) => void
  onDeleteSeries?: (key: string) => void
  onChange: (style: FigureStyle) => void
  onClose: () => void
}

export function GraphicStyleControls({
  style,
  onChange,
  compact = false,
}: {
  style: FigureStyle
  onChange: (style: FigureStyle) => void
  compact?: boolean
}) {
  const set = <K extends keyof FigureStyle>(key: K, value: FigureStyle[K]) => onChange({ ...style, [key]: value })
  return (
    <div className={compact ? 'graphic-style-controls compact' : 'graphic-style-controls'} data-testid="graphic-style-controls">
      <label>
        <span>柱宽比例 <strong data-testid="bar-width-readout">{style.barWidthPct}%</strong></span>
        <input
          data-testid="bar-width"
          type="range"
          min={20}
          max={85}
          step={1}
          value={style.barWidthPct}
          onChange={(event) => set('barWidthPct', Number(event.target.value))}
        />
      </label>
      <label>
        <span>柱子圆角 <strong>{style.barBorderRadius} px</strong></span>
        <input
          data-testid="bar-radius"
          type="range"
          min={0}
          max={10}
          step={1}
          value={style.barBorderRadius}
          onChange={(event) => set('barBorderRadius', Number(event.target.value))}
        />
      </label>
      <label>
        <span>折线线宽 <strong>{style.lineWidth.toFixed(1)} px</strong></span>
        <input
          data-testid="line-width"
          type="range"
          min={1}
          max={6}
          step={0.1}
          value={style.lineWidth}
          onChange={(event) => set('lineWidth', Number(event.target.value))}
        />
      </label>
      <label>
        <span>数据点大小 <strong>{style.symbolSize} px</strong></span>
        <input
          data-testid="symbol-size"
          type="range"
          min={2}
          max={16}
          step={1}
          value={style.symbolSize}
          onChange={(event) => set('symbolSize', Number(event.target.value))}
        />
      </label>
      <label>
        <span>填充透明度 <strong>{style.seriesOpacity}%</strong></span>
        <input
          data-testid="series-opacity"
          type="range"
          min={30}
          max={100}
          step={1}
          value={style.seriesOpacity}
          onChange={(event) => set('seriesOpacity', Number(event.target.value))}
        />
      </label>
      <label>
        <span>图形边框线宽 <strong>{style.barBorderWidth.toFixed(1)} px</strong></span>
        <input
          data-testid="bar-border"
          type="range"
          min={0}
          max={3}
          step={0.1}
          value={style.barBorderWidth}
          onChange={(event) => set('barBorderWidth', Number(event.target.value))}
        />
      </label>
    </div>
  )
}

export function GraphicStylePopover({
  style,
  anchor,
  chartHost,
  seriesKey,
  seriesLabel,
  canDeleteSeries,
  onSeriesLabel,
  onSeriesColor,
  onDeleteSeries,
  onChange,
  onClose,
}: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [position, setPosition] = useState({ left: 8, top: 8 })

  useLayoutEffect(() => {
    const node = ref.current
    const width = node?.offsetWidth ?? 280
    const height = node?.offsetHeight ?? 360
    const maxLeft = Math.max(8, window.innerWidth - width - 8)
    const maxTop = Math.max(8, window.innerHeight - height - 8)
    const below = anchor.y + 12
    const above = anchor.y - height - 12
    const preferredTop = below + height <= window.innerHeight - 8 ? below : above
    setPosition({
      left: Math.min(Math.max(8, anchor.x), maxLeft),
      top: Math.min(Math.max(8, preferredTop), maxTop),
    })
  }, [anchor.x, anchor.y, style])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    const onPointer = (event: MouseEvent) => {
      const node = event.target as Node
      if (ref.current?.contains(node)) return
      if (chartHost?.contains(node)) return
      onClose()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('mousedown', onPointer)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('mousedown', onPointer)
    }
  }, [chartHost, onClose])

  return (
    <div
      ref={ref}
      className="text-format-popover graphic-style-popover"
      data-testid="graphic-style-popover"
      style={{ left: position.left, top: position.top }}
      onMouseDown={(event) => event.stopPropagation()}
    >
      <div className="text-format-head">
        <strong>图形样式</strong>
        <div>
          <button
            type="button"
            data-testid="graphic-style-reset"
            onClick={() => onChange({ ...style, ...GRAPHIC_STYLE_DEFAULTS })}
          >
            重置为默认
          </button>
          <button type="button" className="icon-quiet" data-testid="graphic-style-close" aria-label="关闭" onClick={onClose}>
            ×
          </button>
        </div>
      </div>
      {seriesKey && (
        <>
          <label className="text-format-field">
            编辑系列名称
            <input
              data-testid="graphic-series-name"
              value={seriesLabel ?? seriesKey}
              onChange={(event) => onSeriesLabel?.(seriesKey, event.target.value)}
            />
          </label>
          <label className="text-format-field">
            系列颜色
            <input
              data-testid="graphic-series-color"
              type="color"
              value={style.seriesColors?.[seriesKey] ?? '#1F4E79'}
              onChange={(event) => onSeriesColor?.(seriesKey, event.target.value)}
            />
          </label>
        </>
      )}
      <GraphicStyleControls style={style} onChange={onChange} compact />
      {seriesKey && (
        <button
          type="button"
          className="text-format-danger"
          data-testid="graphic-delete-series"
          disabled={!canDeleteSeries}
          onClick={() => onDeleteSeries?.(seriesKey)}
        >
          删除该系列
        </button>
      )}
    </div>
  )
}
