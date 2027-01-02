import { useState } from 'react'
import { figureColors } from '../theme/palettes'
import { ARROW_HEADS, LINE_DASHES, MARKER_SHAPES } from '../charts/lineStyles'
import { styleElements } from '../charts/styleElements'
import {
  FAMILY_PRESETS,
  HATCHES,
  addChartSeries,
  applyChartPreset,
  chartFamily,
  chartSeriesKeys,
  familyTitle,
  normalizeChartPreset,
  patchChartOptions,
  patchSeriesChartStyle,
  removeChartSeries,
  resolveSeriesChartStyle,
  resolvedChartOptions,
  seriesEditKind,
} from '../charts/chartStyles'
import type { FigureStyle, Sheet, TemplateId } from '../types'

type Props = {
  style: FigureStyle
  templateId: TemplateId
  sheet?: Sheet
  onChange: (style: FigureStyle) => void
  onSheetChange?: (sheet: Sheet) => void
}

export function ChartStyleControls({ style, templateId, sheet, onChange, onSheetChange }: Props) {
  const family = chartFamily(templateId)
  const presets = FAMILY_PRESETS[family]
  const preset = normalizeChartPreset(family, style.chartPreset) ?? ''
  const opts = resolvedChartOptions(style)
  const editKeys = sheet ? chartSeriesKeys(templateId, sheet) : []
  const elements = sheet ? styleElements(templateId, sheet, style) : []
  const keys = elements.map((item) => item.key)
  const [seriesKey, setSeriesKey] = useState(keys[0] ?? '')
  const activeKey = keys.includes(seriesKey) ? seriesKey : (keys[0] ?? '')
  const index = Math.max(0, keys.indexOf(activeKey))
  const active = elements.find((item) => item.key === activeKey)
  const series = activeKey ? resolveSeriesChartStyle(style, activeKey, index) : null
  const colors = figureColors(style)
  const editable = seriesEditKind(templateId)
  const patch = (next: Parameters<typeof patchSeriesChartStyle>[2]) => {
    if (!activeKey) return
    onChange(patchSeriesChartStyle(style, activeKey, next))
  }

  return (
    <div className="line-style-controls" data-testid="chart-style-controls">
      <div className="line-preset-grid" role="group" aria-label={familyTitle(family)}>
        {presets.map((item) => (
          <button
            key={item.id}
            type="button"
            data-testid={`chart-preset-${item.id}`}
            className={preset === item.id ? 'active' : ''}
            aria-pressed={preset === item.id}
            onClick={() => onChange(applyChartPreset(style, templateId, item.id))}
          >
            {item.name}
          </button>
        ))}
      </div>

      {family === 'bar' && (
        <div className="line-style-checks">
          <label className="line-style-check">
            <input type="checkbox" data-testid="chart-error-bars" checked={opts.showErrorBars} onChange={(event) => onChange(patchChartOptions(style, { showErrorBars: event.target.checked }))} />
            <span>误差棒</span>
          </label>
          <label className="line-style-check">
            <input type="checkbox" data-testid="chart-value-labels" checked={opts.showValueLabels} onChange={(event) => onChange(patchChartOptions(style, { showValueLabels: event.target.checked }))} />
            <span>数值标签</span>
          </label>
          <label>
            填充纹理
            <select data-testid="chart-hatch" value={opts.hatch} onChange={(event) => onChange(patchChartOptions(style, { hatch: event.target.value as typeof opts.hatch }))}>
              {HATCHES.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
        </div>
      )}

      {family === 'area' && (
        <div className="line-style-grid">
          <label>
            透明度
            <input data-testid="chart-area-opacity" type="range" min={0.1} max={1} step={0.05} value={opts.areaOpacity} onChange={(event) => onChange(patchChartOptions(style, { areaOpacity: Number(event.target.value) }))} />
          </label>
          <label className="line-style-check">
            <input type="checkbox" data-testid="chart-area-line" checked={opts.areaLine} onChange={(event) => onChange(patchChartOptions(style, { areaLine: event.target.checked }))} />
            <span>显示轮廓线</span>
          </label>
        </div>
      )}

      {family === 'box' && (
        <div className="line-style-checks">
          <label className="line-style-check">
            <input type="checkbox" data-testid="chart-show-points" checked={opts.showPoints} onChange={(event) => onChange(patchChartOptions(style, { showPoints: event.target.checked }))} />
            <span>显示散点</span>
          </label>
          <label className="line-style-check">
            <input type="checkbox" data-testid="chart-notch" checked={opts.notch} onChange={(event) => onChange(patchChartOptions(style, { notch: event.target.checked }))} />
            <span>缺口</span>
          </label>
          <label className="line-style-check">
            <input type="checkbox" data-testid="chart-show-mean" checked={opts.showMean} onChange={(event) => onChange(patchChartOptions(style, { showMean: event.target.checked }))} />
            <span>均值标记</span>
          </label>
        </div>
      )}

      {family === 'histogram' && (
        <div className="line-style-grid">
          <label>
            组数
            <input data-testid="chart-hist-bins" type="range" min={4} max={40} step={1} value={opts.histBins} onChange={(event) => onChange(patchChartOptions(style, { histBins: Number(event.target.value) }))} />
          </label>
          <label className="line-style-check">
            <input type="checkbox" data-testid="chart-hist-density" checked={opts.histDensity} onChange={(event) => onChange(patchChartOptions(style, { histDensity: event.target.checked }))} />
            <span>密度曲线</span>
          </label>
        </div>
      )}

      {family === 'radar' && (
        <div className="line-style-checks">
          <label className="line-style-check">
            <input type="checkbox" data-testid="chart-radar-fill" checked={opts.radarFill} onChange={(event) => onChange(patchChartOptions(style, { radarFill: event.target.checked }))} />
            <span>填充</span>
          </label>
          <label className="line-style-check">
            <input type="checkbox" data-testid="chart-radar-markers" checked={opts.radarMarkers} onChange={(event) => onChange(patchChartOptions(style, { radarMarkers: event.target.checked }))} />
            <span>标记点</span>
          </label>
        </div>
      )}

      {(family === 'heatmap' || family === 'contour') && (
        <div className="line-style-checks">
          {family === 'heatmap' && (
            <>
              <label className="line-style-check">
                <input type="checkbox" data-testid="chart-heat-labels" checked={opts.heatLabels} onChange={(event) => onChange(patchChartOptions(style, { heatLabels: event.target.checked }))} />
                <span>数值标签</span>
              </label>
              <label className="line-style-check">
                <input type="checkbox" data-testid="chart-heat-border" checked={opts.heatBorder} onChange={(event) => onChange(patchChartOptions(style, { heatBorder: event.target.checked }))} />
                <span>网格描边</span>
              </label>
            </>
          )}
          {family === 'contour' && (
            <>
              <label className="line-style-check">
                <input type="checkbox" data-testid="chart-contour-lines" checked={opts.contourLines} onChange={(event) => onChange(patchChartOptions(style, { contourLines: event.target.checked }))} />
                <span>等高线</span>
              </label>
              <label className="line-style-check">
                <input type="checkbox" data-testid="chart-contour-labels" checked={opts.contourLabels} onChange={(event) => onChange(patchChartOptions(style, { contourLabels: event.target.checked }))} />
                <span>等高标注</span>
              </label>
            </>
          )}
        </div>
      )}

      {family === 'scatter' && (
        <div className="line-style-checks">
          <label className="line-style-check">
            <input type="checkbox" data-testid="chart-scatter-connect" checked={opts.scatterConnect} onChange={(event) => onChange(patchChartOptions(style, { scatterConnect: event.target.checked }))} />
            <span>连接线</span>
          </label>
          <label className="line-style-check">
            <input type="checkbox" data-testid="chart-scatter-fit" checked={opts.scatterFit} onChange={(event) => onChange(patchChartOptions(style, { scatterFit: event.target.checked }))} />
            <span>拟合线</span>
          </label>
        </div>
      )}

      {keys.length > 0 && (
        <div className="line-series-row">
          <label>
            当前元素
            <select data-testid="chart-series-select" value={activeKey} onChange={(event) => setSeriesKey(event.target.value)}>
              {elements.map((item) => <option key={item.key} value={item.key}>{style.seriesLabels?.[item.key] || item.name}</option>)}
            </select>
          </label>
          {editable && editable !== 'line' && sheet && onSheetChange && editKeys.length > 0 && (
            <div className="line-series-actions">
              <button type="button" data-testid="chart-add-series" onClick={() => {
                const next = addChartSeries(templateId, sheet)
                onSheetChange(next)
                setSeriesKey(chartSeriesKeys(templateId, next).at(-1) ?? '')
              }}>增序列</button>
              <button type="button" data-testid="chart-remove-series" disabled={keys.length <= 1} onClick={() => {
                const next = removeChartSeries(templateId, sheet, activeKey)
                onSheetChange(next)
                setSeriesKey(chartSeriesKeys(templateId, next)[0] ?? '')
              }}>删序列</button>
            </div>
          )}
        </div>
      )}

      {series && activeKey && (
        <>
          <div className="line-style-grid">
            {(active?.markers || family === 'scatter' || family === 'line' || family === 'radar' || family === 'box') && (
              <>
                <label>
                  标记
                  <select data-testid="chart-series-marker" value={series.marker ?? 'circle'} onChange={(event) => patch({ marker: event.target.value as typeof series.marker })}>
                    {MARKER_SHAPES.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </select>
                </label>
                <label>
                  点大小
                  <input data-testid="chart-series-marker-size" type="range" min={2} max={16} step={1} value={series.markerSize ?? style.symbolSize} onChange={(event) => patch({ markerSize: Number(event.target.value) })} />
                </label>
              </>
            )}
            {(active?.lines || family === 'line' || family === 'scatter' || family === 'radar' || family === 'area') && (
              <>
                <label>
                  线宽
                  <input data-testid="chart-series-line-width" type="range" min={0} max={6} step={0.1} value={series.lineWidth ?? style.lineWidth} onChange={(event) => patch({ lineWidth: Number(event.target.value) })} />
                </label>
                <label>
                  线型
                  <select data-testid="chart-series-line-type" value={series.lineType ?? 'solid'} onChange={(event) => patch({ lineType: event.target.value as typeof series.lineType, showLine: event.target.value !== 'none' })}>
                    {LINE_DASHES.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </select>
                </label>
              </>
            )}
            {active?.arrows && (
              <>
                <label>
                  箭头
                  <select data-testid="chart-series-arrow" value={series.arrowHead ?? 'filled'} onChange={(event) => patch({ arrowHead: event.target.value as typeof series.arrowHead })}>
                    {ARROW_HEADS.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </select>
                </label>
                <label>
                  箭头大小
                  <input data-testid="chart-series-arrow-size" type="range" min={4} max={24} step={1} value={series.arrowSize ?? 10} onChange={(event) => patch({ arrowSize: Number(event.target.value) })} />
                </label>
              </>
            )}
            <label>
              透明度
              <input data-testid="chart-series-opacity" type="range" min={0.05} max={1} step={0.05} value={series.opacity ?? 1} onChange={(event) => patch({ opacity: Number(event.target.value) })} />
            </label>
            {family === 'bar' && (
              <label>
                纹理
                <select data-testid="chart-series-hatch" value={series.hatch ?? 'none'} onChange={(event) => patch({ hatch: event.target.value as typeof series.hatch })}>
                  {HATCHES.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              </label>
            )}
          </div>
          <div className="line-style-checks">
            {(active?.markers || family === 'scatter' || family === 'line' || family === 'radar') && (
              <label className="line-style-check">
                <input type="checkbox" data-testid="chart-series-filled" checked={series.markerFilled !== false} onChange={(event) => patch({ markerFilled: event.target.checked })} />
                <span>实心点</span>
              </label>
            )}
            <label className="line-style-check">
              <input type="checkbox" data-testid="chart-series-edge" checked={series.edge === true} onChange={(event) => patch({ edge: event.target.checked })} />
              <span>描边</span>
            </label>
          </div>
          <div className="line-color-row" data-testid="chart-series-color-row">
            <span>颜色</span>
            <div className="line-color-swatches">
              {colors.map((color) => (
                <button
                  key={color}
                  type="button"
                  className={series.color.toLowerCase() === color.toLowerCase() ? 'active' : ''}
                  style={{ background: color }}
                  aria-label={`系列颜色 ${color}`}
                  onClick={() => onChange({
                    ...patchSeriesChartStyle(style, activeKey, { color }),
                    seriesColors: { ...(style.seriesColors ?? {}), [activeKey]: color },
                  })}
                />
              ))}
            </div>
            <input
              data-testid="chart-series-color"
              type="color"
              value={series.color}
              onChange={(event) => onChange({
                ...patchSeriesChartStyle(style, activeKey, { color: event.target.value }),
                seriesColors: { ...(style.seriesColors ?? {}), [activeKey]: event.target.value },
              })}
            />
          </div>
        </>
      )}
    </div>
  )
}
