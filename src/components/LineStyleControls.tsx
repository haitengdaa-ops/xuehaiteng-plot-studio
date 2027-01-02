import { figureColors } from '../theme/palettes'
import {
  LINE_DASHES,
  LINE_PRESETS,
  MARKER_SHAPES,
  addLineSeries,
  applyLinePreset,
  lineSeriesKeys,
  normalizeLinePreset,
  patchSeriesLineStyle,
  removeLineSeries,
  resolveSeriesLineStyle,
  seriesColor,
} from '../charts/lineStyles'
import { patchSeriesChartStyle, resolveSeriesChartStyle } from '../charts/chartStyles'
import type { FigureStyle, LinePresetId, Sheet } from '../types'
import { useState } from 'react'

type Props = {
  style: FigureStyle
  sheet: Sheet
  onChange: (style: FigureStyle) => void
  onSheetChange: (sheet: Sheet) => void
}

export function LineStyleControls({ style, sheet, onChange, onSheetChange }: Props) {
  const seriesKeys = lineSeriesKeys(sheet)
  const keys = seriesKeys.flatMap((key) => [key, `${key}误差带`])
  const preset = normalizeLinePreset(style.linePreset)
  const [seriesKey, setSeriesKey] = useState(keys[0] ?? '')
  const activeKey = keys.includes(seriesKey) ? seriesKey : (keys[0] ?? '')
  const band = activeKey.endsWith('误差带')
  const ownerKey = band ? activeKey.slice(0, -3) : activeKey
  const index = Math.max(0, seriesKeys.indexOf(ownerKey))
  const line = resolveSeriesLineStyle(style, ownerKey, index)
  const bandStyle = band ? resolveSeriesChartStyle(style, activeKey, index) : null
  const colors = figureColors(style)
  const currentColor = band ? (bandStyle?.color ?? seriesColor(style, ownerKey, index)) : (activeKey ? seriesColor(style, activeKey, index) : colors[0])
  const patch = (next: Parameters<typeof patchSeriesLineStyle>[2]) => {
    if (!activeKey) return
    onChange(patchSeriesLineStyle(style, activeKey, next))
  }
  const choosePreset = (id: LinePresetId) => {
    let nextSheet = sheet
    if (id === 'dual' && lineSeriesKeys(sheet).length < 2) nextSheet = addLineSeries(sheet)
    if (nextSheet !== sheet) onSheetChange(nextSheet)
    onChange(applyLinePreset(style, id))
    setSeriesKey(lineSeriesKeys(nextSheet)[0] ?? '')
  }

  return (
    <div className="line-style-controls" data-testid="line-style-controls">
      <div className="line-preset-grid" role="group" aria-label="折线样式">
        {LINE_PRESETS.map((item) => (
          <button
            key={item.id}
            type="button"
            data-testid={`line-preset-${item.id}`}
            className={preset === item.id ? 'active' : ''}
            aria-pressed={preset === item.id}
            onClick={() => choosePreset(item.id)}
          >
            {item.name}
          </button>
        ))}
      </div>
      {preset === 'dual' && (
        <label className="line-style-check">
          <input
            type="checkbox"
            data-testid="line-dual-axis"
            checked={style.lineDualAxis === true}
            onChange={(event) => onChange({
              ...style,
              lineDualAxis: event.target.checked,
              spines: event.target.checked ? { ...style.spines, right: true } : style.spines,
            })}
          />
          <span>双 Y 轴</span>
        </label>
      )}
      <div className="line-series-row">
        <label>
          当前元素
          <select data-testid="line-series-select" value={activeKey} onChange={(event) => setSeriesKey(event.target.value)}>
            {keys.map((key) => <option key={key} value={key}>{style.seriesLabels?.[key] || key}</option>)}
          </select>
        </label>
        <div className="line-series-actions">
          <button type="button" data-testid="line-add-series" onClick={() => {
            const next = addLineSeries(sheet)
            onSheetChange(next)
            if (preset === 'single' || preset === 'dual') onChange(applyLinePreset(style, 'markers'))
            setSeriesKey(lineSeriesKeys(next).at(-1) ?? '')
          }}>增序列</button>
          <button type="button" data-testid="line-remove-series" disabled={seriesKeys.length <= 1} onClick={() => {
            const next = removeLineSeries(sheet, ownerKey)
            onSheetChange(next)
            setSeriesKey(lineSeriesKeys(next)[0] ?? '')
          }}>删序列</button>
        </div>
      </div>
      {activeKey && band && bandStyle && (
        <>
          <div className="line-style-grid">
            <label>
              线宽
              <input data-testid="band-line-width" type="range" min={0} max={6} step={0.1} value={style.seriesChartStyles?.[activeKey]?.lineWidth ?? 0} onChange={(event) => onChange(patchSeriesChartStyle(style, activeKey, { lineWidth: Number(event.target.value) }))} />
            </label>
            <label>
              线型
              <select data-testid="band-line-type" value={bandStyle.lineType ?? 'solid'} onChange={(event) => onChange(patchSeriesChartStyle(style, activeKey, { lineType: event.target.value as typeof bandStyle.lineType, showLine: event.target.value !== 'none' }))}>
                {LINE_DASHES.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <label>
              透明度
              <input data-testid="band-opacity" type="range" min={0.05} max={1} step={0.05} value={style.seriesChartStyles?.[activeKey]?.opacity ?? 0.16} onChange={(event) => onChange(patchSeriesChartStyle(style, activeKey, { opacity: Number(event.target.value) }))} />
            </label>
          </div>
          <div className="line-color-row" data-testid="band-color-row">
            <span>颜色</span>
            <div className="line-color-swatches">
              {colors.map((color) => (
                <button
                  key={color}
                  type="button"
                  className={currentColor.toLowerCase() === color.toLowerCase() ? 'active' : ''}
                  style={{ background: color }}
                  aria-label={`误差带颜色 ${color}`}
                  onClick={() => onChange(patchSeriesChartStyle(style, activeKey, { color }))}
                />
              ))}
            </div>
            <input
              data-testid="band-color"
              type="color"
              value={currentColor}
              onChange={(event) => onChange(patchSeriesChartStyle(style, activeKey, { color: event.target.value }))}
            />
          </div>
        </>
      )}
      {activeKey && !band && (
        <>
          <div className="line-style-grid">
            <label>
              线宽
              <input data-testid="series-line-width" type="range" min={1} max={6} step={0.1} value={line.lineWidth ?? style.lineWidth} onChange={(event) => patch({ lineWidth: Number(event.target.value) })} />
            </label>
            <label>
              线型
              <select data-testid="series-line-type" value={line.lineType ?? 'solid'} onChange={(event) => patch({ lineType: event.target.value as typeof line.lineType, showLine: event.target.value !== 'none' })}>
                {LINE_DASHES.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <label>
              标记
              <select data-testid="series-marker" value={line.marker ?? 'circle'} onChange={(event) => patch({ marker: event.target.value as typeof line.marker })}>
                {MARKER_SHAPES.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <label>
              点大小
              <input data-testid="series-marker-size" type="range" min={2} max={16} step={1} value={line.markerSize ?? style.symbolSize} onChange={(event) => patch({ markerSize: Number(event.target.value) })} />
            </label>
            <label>
              透明度
              <input data-testid="series-line-opacity" type="range" min={0.05} max={1} step={0.05} value={line.opacity ?? 1} onChange={(event) => patch({ opacity: Number(event.target.value) })} />
            </label>
          </div>
          <div className="line-style-checks">
            <label className="line-style-check">
              <input type="checkbox" data-testid="series-marker-filled" checked={line.markerFilled !== false} onChange={(event) => patch({ markerFilled: event.target.checked })} />
              <span>实心点</span>
            </label>
            <label className="line-style-check">
              <input type="checkbox" data-testid="series-show-line" checked={line.showLine !== false} onChange={(event) => patch({ showLine: event.target.checked })} />
              <span>显示折线</span>
            </label>
            <label className="line-style-check">
              <input type="checkbox" data-testid="series-smooth" checked={line.smooth === true} onChange={(event) => patch({ smooth: event.target.checked, step: event.target.checked ? false : line.step })} />
              <span>平滑</span>
            </label>
            <label className="line-style-check">
              <input type="checkbox" data-testid="series-step" checked={line.step === true} onChange={(event) => patch({ step: event.target.checked, smooth: event.target.checked ? false : line.smooth })} />
              <span>阶梯</span>
            </label>
            <label className="line-style-check">
              <input type="checkbox" data-testid="series-area" checked={line.area === true} onChange={(event) => patch({ area: event.target.checked })} />
              <span>面积</span>
            </label>
            <label className="line-style-check">
              <input type="checkbox" data-testid="series-error-band" checked={line.errorBand !== false} onChange={(event) => patch({ errorBand: event.target.checked })} />
              <span>误差带</span>
            </label>
            {preset === 'dual' && style.lineDualAxis && (
              <label className="line-style-check">
                <input type="checkbox" data-testid="series-right-axis" checked={line.yAxisIndex === 1} onChange={(event) => patch({ yAxisIndex: event.target.checked ? 1 : 0 })} />
                <span>右轴</span>
              </label>
            )}
          </div>
          <div className="line-color-row" data-testid="series-color-row">
            <span>颜色</span>
            <div className="line-color-swatches">
              {colors.map((color) => (
                <button
                  key={color}
                  type="button"
                  className={currentColor.toLowerCase() === color.toLowerCase() ? 'active' : ''}
                  style={{ background: color }}
                  aria-label={`系列颜色 ${color}`}
                  onClick={() => onChange({ ...style, seriesColors: { ...(style.seriesColors ?? {}), [activeKey]: color } })}
                />
              ))}
            </div>
            <input
              data-testid="series-line-color"
              type="color"
              value={currentColor}
              onChange={(event) => onChange({ ...style, seriesColors: { ...(style.seriesColors ?? {}), [activeKey]: event.target.value } })}
            />
          </div>
        </>
      )}
    </div>
  )
}
