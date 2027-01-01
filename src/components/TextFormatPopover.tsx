import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  ELEMENT_FONT_CHOICES,
  TEXT_SWATCHES,
  TEXT_TARGET_LABEL,
  elementStyle,
} from '../charts/elementStyles'
import { LegendLayoutControls } from './LegendLayoutControls'
import { TitleLayoutControls } from './TitleLayoutControls'
import type { ChartTextTarget, ElementTextStyle, FigureStyle } from '../types'

type Props = {
  target: ChartTextTarget
  style: FigureStyle
  anchor: { x: number; y: number }
  chartHost?: HTMLElement | null
  seriesItems?: { key: string; label: string }[]
  seriesKey?: string
  dataIndex?: number
  categoryLabel?: string
  defaultSignificance?: string
  defaultDataLabel?: string
  onChange: (patch: ElementTextStyle) => void
  onTextChange: (text: string) => void
  onSeriesLabel?: (key: string, label: string) => void
  onSignificanceLabel?: (index: number, label: string) => void
  onDataLabel?: (key: string, label: string) => void
  onDelete?: () => void
  onReset: () => void
  onResetPosition?: () => void
  canResetPosition?: boolean
  onStyleChange?: (style: FigureStyle) => void
  onClose: () => void
}

const NUMBER_TARGETS: ChartTextTarget[] = ['xAxisTicks', 'yAxisTicks', 'dataLabels']
const TEXT_TARGETS: ChartTextTarget[] = ['title', 'xAxisName', 'yAxisName']

function deleteLabel(target: ChartTextTarget): string {
  if (target === 'legend') return '删除图例'
  if (target === 'xAxisTicks' || target === 'yAxisTicks') return '隐藏刻度'
  return '删除'
}

function currentText(style: FigureStyle, target: ChartTextTarget): string {
  const own = elementStyle(style, target).text
  if (own !== undefined) return own
  if (target === 'title') return style.title
  if (target === 'xAxisName') return style.xlabel
  if (target === 'yAxisName') return style.ylabel
  return ''
}

export function TextFormatPopover({
  target,
  style,
  anchor,
  chartHost,
  seriesItems = [],
  seriesKey,
  dataIndex,
  categoryLabel,
  defaultSignificance,
  defaultDataLabel,
  onChange,
  onTextChange,
  onSeriesLabel,
  onSignificanceLabel,
  onDataLabel,
  onDelete,
  onReset,
  onResetPosition,
  canResetPosition,
  onStyleChange,
  onClose,
}: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const own = elementStyle(style, target)
  const [position, setPosition] = useState({ left: 8, top: 8 })

  useLayoutEffect(() => {
    const node = ref.current
    const width = node?.offsetWidth ?? 292
    const height = node?.offsetHeight ?? (NUMBER_TARGETS.includes(target) ? 460 : 360)
    const maxLeft = Math.max(8, window.innerWidth - width - 8)
    const maxTop = Math.max(8, window.innerHeight - height - 8)
    const below = anchor.y + 12
    const above = anchor.y - height - 12
    const preferredTop = below + height <= window.innerHeight - 8 ? below : above
    setPosition({
      left: Math.min(Math.max(8, anchor.x), maxLeft),
      top: Math.min(Math.max(8, preferredTop), maxTop),
    })
  }, [anchor.x, anchor.y, target, style])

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

  const fontSize = own.fontSize ?? (target === 'title' ? style.titleSize : style.fontSize)

  return (
    <div
      ref={ref}
      className={`text-format-popover${target === 'legend' ? ' is-legend' : ''}`}
      data-testid="text-format-popover"
      style={{ left: position.left, top: position.top }}
      onMouseDown={(event) => event.stopPropagation()}
    >
      <div className="text-format-head">
        <strong data-testid="text-format-target">{TEXT_TARGET_LABEL[target]}</strong>
        <div>
          {canResetPosition && onResetPosition && (
            <button type="button" data-testid="text-format-reset-position" onClick={onResetPosition}>重置位置</button>
          )}
          <button type="button" data-testid="text-format-reset" onClick={onReset}>重置为默认</button>
          <button type="button" className="icon-quiet" data-testid="text-format-close" aria-label="关闭" onClick={onClose}>×</button>
        </div>
      </div>

      {TEXT_TARGETS.includes(target) && (
        <label className="text-format-field">
          编辑文字
          <input
            data-testid="text-format-text"
            value={currentText(style, target)}
            onChange={(event) => onTextChange(event.target.value)}
          />
        </label>
      )}

      {target === 'title' && onStyleChange && <TitleLayoutControls style={style} onChange={onStyleChange} compact />}

      {target === 'legend' && seriesItems.length > 0 && (
        <div className="text-format-series" data-testid="legend-series-editors">
          {seriesItems.map((item) => (
            <label key={item.key} className="text-format-field">
              编辑 {item.key}
              <input
                data-testid={`legend-series-${item.key}`}
                value={item.label}
                onChange={(event) => onSeriesLabel?.(item.key, event.target.value)}
              />
            </label>
          ))}
        </div>
      )}

      {target === 'legend' && onStyleChange && (
        <LegendLayoutControls style={style} onChange={onStyleChange} compact />
      )}

      {target === 'significance' && dataIndex !== undefined && (
        <label className="text-format-field">
          编辑标注{categoryLabel ? `（${categoryLabel}）` : ''}
          <input
            data-testid="significance-text"
            value={style.significanceLabels?.[String(dataIndex)] ?? defaultSignificance ?? ''}
            onChange={(event) => onSignificanceLabel?.(dataIndex, event.target.value)}
          />
        </label>
      )}

      {target === 'dataLabels' && dataIndex !== undefined && seriesKey && (
        <label className="text-format-field">
          编辑标签
          <input
            data-testid="data-label-text"
            value={style.dataLabelOverrides?.[`${seriesKey}:${dataIndex}`] ?? defaultDataLabel ?? ''}
            placeholder="自定义标签文字"
            onChange={(event) => onDataLabel?.(`${seriesKey}:${dataIndex}`, event.target.value)}
          />
        </label>
      )}

      <label className="text-format-field">
        字体
        <select
          data-testid="text-format-font"
          value={own.fontFamily ?? ''}
          onChange={(event) => onChange({ fontFamily: event.target.value || undefined })}
        >
          {ELEMENT_FONT_CHOICES.map((font) => (
            <option key={font.id} value={font.value}>{font.name}</option>
          ))}
        </select>
      </label>

      <label className="text-format-field">
        字号
        <span className="text-format-stepper">
          <button type="button" data-testid="text-format-size-down" onClick={() => onChange({ fontSize: Math.max(8, fontSize - 1) })}>−</button>
          <input
            data-testid="text-format-size"
            type="number"
            min={8}
            max={32}
            value={fontSize}
            onChange={(event) => onChange({ fontSize: Math.min(32, Math.max(8, Number(event.target.value) || 8)) })}
          />
          <button type="button" data-testid="text-format-size-up" onClick={() => onChange({ fontSize: Math.min(32, fontSize + 1) })}>+</button>
        </span>
      </label>

      <div className="text-format-row">
        <button
          type="button"
          data-testid="text-format-bold"
          className={own.fontWeight === 'bold' ? 'active' : ''}
          onClick={() => onChange({ fontWeight: own.fontWeight === 'bold' ? 'normal' : 'bold' })}
        >
          B
        </button>
        <button
          type="button"
          data-testid="text-format-italic"
          className={own.fontStyle === 'italic' ? 'active' : ''}
          onClick={() => onChange({ fontStyle: own.fontStyle === 'italic' ? 'normal' : 'italic' })}
        >
          I
        </button>
      </div>

      <div className="text-format-field">
        颜色
        <div className="text-format-swatches">
          {TEXT_SWATCHES.map((color) => (
            <button
              key={color}
              type="button"
              data-testid={`text-format-swatch-${color}`}
              className={own.color === color ? 'active' : ''}
              style={{ background: color }}
              aria-label={color}
              onClick={() => onChange({ color })}
            />
          ))}
          <input
            data-testid="text-format-color"
            type="color"
            value={own.color ?? '#111827'}
            onChange={(event) => onChange({ color: event.target.value })}
          />
        </div>
      </div>

      {NUMBER_TARGETS.includes(target) && (
        <>
          <label className="text-format-field">
            格式类型
            <select
              data-testid="text-format-number"
              value={own.numberFormat ?? 'auto'}
              onChange={(event) => onChange({ numberFormat: event.target.value as ElementTextStyle['numberFormat'] })}
            >
              <option value="auto">自动</option>
              <option value="fixed">固定小数</option>
              <option value="scientific">科学计数法</option>
              <option value="percent">百分比 (%)</option>
              <option value="thousands">千分位</option>
            </select>
          </label>
          <label className="text-format-field">
            小数位数
            <select
              data-testid="text-format-decimals"
              value={own.decimals ?? style.numberDecimals ?? 2}
              onChange={(event) => {
                const value = event.target.value
                onChange({ decimals: value === 'auto' ? 'auto' : Number(value) as 0 | 1 | 2 | 3 | 4 })
              }}
            >
              <option value="auto">自动</option>
              <option value="0">0</option>
              <option value="1">1</option>
              <option value="2">2</option>
              <option value="3">3</option>
              <option value="4">4</option>
            </select>
          </label>
          {(target === 'xAxisTicks' || target === 'yAxisTicks') && (
            <label className="text-format-field">
              旋转角度
              <select
                data-testid="text-format-rotate"
                value={own.rotate ?? 0}
                onChange={(event) => onChange({ rotate: Number(event.target.value) as 0 | 30 | 45 | 90 })}
              >
                <option value="0">0°</option>
                <option value="30">30°</option>
                <option value="45">45°</option>
                <option value="90">90°</option>
              </select>
            </label>
          )}
        </>
      )}

      {onDelete && (
        <button type="button" className="text-format-danger" data-testid="text-format-delete" onClick={onDelete}>
          {deleteLabel(target)}
        </button>
      )}
    </div>
  )
}
