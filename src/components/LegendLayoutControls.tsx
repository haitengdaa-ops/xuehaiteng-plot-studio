import { resolvedLegendOrient, resolvedLegendPosition } from '../charts/layout'
import type { FigureStyle } from '../types'

type Props = {
  style: FigureStyle
  onChange: (style: FigureStyle) => void
  compact?: boolean
}

const PRESETS: { id: FigureStyle['legendPosition']; label: string }[] = [
  { id: 'top', label: '顶部居中' },
  { id: 'bottom', label: '底部居中' },
  { id: 'topRight', label: '右上角（图内）' },
  { id: 'topLeft', label: '左上角（图内）' },
  { id: 'right', label: '右侧' },
]

export function LegendLayoutControls({ style, onChange, compact }: Props) {
  const orient = resolvedLegendOrient(style)
  const position = resolvedLegendPosition(style)
  const gap = style.legendItemGap ?? 14
  const size = style.legendItemSize ?? 12
  const boxed = style.legendBox === true

  const patch = (next: Partial<FigureStyle>) => {
    onChange({ ...style, showLegend: true, ...next })
  }

  const applyPreset = (legendPosition: FigureStyle['legendPosition']) => {
    const next = { ...style, showLegend: true, legendPosition }
    delete next.legendDrag
    onChange(next)
  }

  const restoreDefault = () => {
    const next = { ...style }
    delete next.legendDrag
    onChange(next)
  }

  return (
    <div className={`legend-layout-controls${compact ? ' is-compact' : ''}`} data-testid="legend-layout-controls">
      <div className="legend-layout-block">
        <span>排列方式</span>
        <div className="segmented legend-orient-toggle">
          <button
            type="button"
            data-testid="legend-orient-horizontal"
            className={orient === 'horizontal' ? 'active' : ''}
            onClick={() => patch({ legendOrient: 'horizontal' })}
          >
            横排
          </button>
          <button
            type="button"
            data-testid="legend-orient-vertical"
            className={orient === 'vertical' ? 'active' : ''}
            onClick={() => patch({ legendOrient: 'vertical' })}
          >
            竖排
          </button>
        </div>
      </div>

      <div className="legend-layout-block">
        <span>快捷位置</span>
        <div className="legend-preset-grid">
          {PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              data-testid={`legend-preset-${preset.id}`}
              className={!style.legendDrag && position === preset.id ? 'active' : ''}
              onClick={() => applyPreset(preset.id)}
            >
              {preset.label}
            </button>
          ))}
        </div>
        {style.legendDrag && (
          <button type="button" data-testid="legend-restore-default" onClick={restoreDefault}>
            恢复默认
          </button>
        )}
      </div>

      <label className="legend-layout-block">
        <span>项间距 {gap}px</span>
        <input
          type="range"
          min={4}
          max={40}
          step={1}
          data-testid="legend-item-gap"
          value={gap}
          onChange={(event) => patch({ legendItemGap: Number(event.target.value) })}
        />
      </label>

      <label className="legend-layout-block">
        <span>图标尺寸 {size}px</span>
        <input
          type="range"
          min={8}
          max={24}
          step={1}
          data-testid="legend-item-size"
          value={size}
          onChange={(event) => patch({ legendItemSize: Number(event.target.value) })}
        />
      </label>

      <div className="legend-layout-block">
        <span>图例边框</span>
        <div className="segmented legend-box-toggle">
          <button
            type="button"
            data-testid="legend-box-off"
            className={!boxed ? 'active' : ''}
            onClick={() => patch({ legendBox: false })}
          >
            无边框
          </button>
          <button
            type="button"
            data-testid="legend-box-on"
            className={boxed ? 'active' : ''}
            onClick={() => patch({ legendBox: true })}
          >
            白底黑框
          </button>
        </div>
      </div>
    </div>
  )
}
