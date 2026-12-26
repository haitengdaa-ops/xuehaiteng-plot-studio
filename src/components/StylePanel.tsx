import { PALETTES } from '../theme/palettes'
import { FONT_FAMILIES, FONT_SIZE_MAX, FONT_SIZE_MIN, FONT_SIZE_PRESETS, withFontSize } from '../theme/fonts'
import { SIZE_PRESETS, STYLE_PRESETS, applyPreset } from '../theme/presets'
import { resolvedLegendPosition } from '../charts/layout'
import type { FigureStyle, PaletteId, StylePresetId } from '../types'

type Props = {
  style: FigureStyle
  onChange: (style: FigureStyle) => void
}

export function StylePanel({ style, onChange }: Props) {
  const set = <K extends keyof FigureStyle>(key: K, value: FigureStyle[K]) => {
    onChange({ ...style, [key]: value })
  }

  return (
    <div className="style-panel">
      <details className="style-section" open>
        <summary>字体设置</summary>
        <div className="section-body">
          <div className="font-family-list" role="listbox" aria-label="字体类型">
            {FONT_FAMILIES.map((font) => (
              <button
                key={font.id}
                type="button"
                role="option"
                aria-selected={style.fontFamily === font.value}
                className={style.fontFamily === font.value ? 'active' : ''}
                style={{ fontFamily: font.value }}
                onClick={() => onChange({ ...style, fontFamily: font.value })}
              >
                {font.name}
              </button>
            ))}
          </div>
          <div className="font-size-block">
            <span>字体大小</span>
            <div className="font-size-row">
              <button
                type="button"
                aria-label="减小字号"
                disabled={style.fontSize <= FONT_SIZE_MIN}
                onClick={() => onChange(withFontSize(style, style.fontSize - 1))}
              >
                −
              </button>
              <strong>{style.fontSize}px</strong>
              <button
                type="button"
                aria-label="增大字号"
                disabled={style.fontSize >= FONT_SIZE_MAX}
                onClick={() => onChange(withFontSize(style, style.fontSize + 1))}
              >
                +
              </button>
            </div>
            <div className="font-presets">
              {FONT_SIZE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className={style.fontSize === preset.size ? 'active' : ''}
                  onClick={() => onChange(withFontSize(style, preset.size))}
                >
                  {preset.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      </details>

      <details className="style-section" open>
        <summary>期刊预设</summary>
        <div className="section-body">
          <label>
            排版预设
            <select
              value={style.preset}
              onChange={(event) => onChange(applyPreset(style, event.target.value as StylePresetId))}
            >
              {Object.entries(STYLE_PRESETS).map(([id, preset]) => (
                <option key={id} value={id}>
                  {preset.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            刻度方向
            <select
              value={style.tickDirection}
              onChange={(event) => set('tickDirection', event.target.value as 'in' | 'out')}
            >
              <option value="in">内向</option>
              <option value="out">外向</option>
            </select>
          </label>
        </div>
      </details>

      <details className="style-section" open>
        <summary>配色与线宽</summary>
        <div className="section-body">
          <label>
            配色方案
            <select value={style.paletteId} onChange={(event) => set('paletteId', event.target.value as PaletteId)}>
              {PALETTES.map((palette) => (
                <option key={palette.id} value={palette.id}>
                  {palette.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            线宽
            <input
              type="number"
              min={0.6}
              max={3}
              step={0.1}
              value={style.lineWidth}
              onChange={(event) => set('lineWidth', Number(event.target.value))}
            />
          </label>
          <label>
            连续色阶
            <select
              value={style.continuousColormap}
              onChange={(event) => set('continuousColormap', event.target.value as FigureStyle['continuousColormap'])}
            >
              <option value="YlGnBu">YlGnBu</option>
              <option value="Viridis">Viridis</option>
              <option value="RdBu">RdBu</option>
              <option value="PuOr">PuOr</option>
            </select>
          </label>
        </div>
      </details>

      <details className="style-section" open>
        <summary>图例与标题</summary>
        <div className="section-body">
          <label>
            主标题
            <input value={style.title} onChange={(event) => set('title', event.target.value)} />
          </label>
          <label>
            副标题
            <input value={style.subtitle} onChange={(event) => set('subtitle', event.target.value)} />
          </label>
          <label>
            X 轴标签
            <input value={style.xlabel} onChange={(event) => set('xlabel', event.target.value)} />
          </label>
          <label>
            Y 轴标签
            <input value={style.ylabel} onChange={(event) => set('ylabel', event.target.value)} />
          </label>
          <label>
            右轴 / Z 轴标签
            <input value={style.y2label} onChange={(event) => set('y2label', event.target.value)} />
          </label>
          <label>
            图例位置
            <select
              value={resolvedLegendPosition(style)}
              onChange={(event) => set('legendPosition', event.target.value as 'top' | 'bottom' | 'right')}
            >
              <option value="bottom">底部</option>
              <option value="top">顶部</option>
              <option value="right">右侧</option>
            </select>
          </label>
          <label>
            误差类型
            <select value={style.errorType} onChange={(event) => set('errorType', event.target.value as 'SD' | 'SE')}>
              <option value="SD">标准差 SD</option>
              <option value="SE">标准误 SE</option>
            </select>
          </label>
          <div className="checks">
            <label>
              <input type="checkbox" checked={style.showGrid} onChange={(event) => set('showGrid', event.target.checked)} />
              网格线
            </label>
            <label>
              <input
                type="checkbox"
                checked={style.showLegend}
                onChange={(event) => set('showLegend', event.target.checked)}
              />
              图例
            </label>
            <label>
              <input
                type="checkbox"
                checked={style.showLabels}
                onChange={(event) => set('showLabels', event.target.checked)}
              />
              数值标签
            </label>
            <label>
              <input
                type="checkbox"
                checked={style.highlightCollinear}
                onChange={(event) => set('highlightCollinear', event.target.checked)}
              />
              高亮 |r| ≥ 0.75
            </label>
          </div>
        </div>
      </details>

      <details className="style-section">
        <summary>尺寸与分辨率</summary>
        <div className="section-body">
          <div className="size-presets">
            {SIZE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => onChange({ ...style, widthCm: preset.widthCm, heightCm: preset.heightCm })}
              >
                {preset.name}
              </button>
            ))}
          </div>
          <div className="two-col">
            <label>
              宽 (cm)
              <input
                type="number"
                min={6}
                max={24}
                step={0.1}
                value={style.widthCm}
                onChange={(event) => set('widthCm', Number(event.target.value))}
              />
            </label>
            <label>
              高 (cm)
              <input
                type="number"
                min={4}
                max={18}
                step={0.1}
                value={style.heightCm}
                onChange={(event) => set('heightCm', Number(event.target.value))}
              />
            </label>
          </div>
          <p className="rule-note">导出分辨率在导出页选择 300 或 600 dpi。</p>
        </div>
      </details>
      <p className="rule-note">学术规范：避免仅用红绿对比编码，连续变量不要使用彩虹色阶。</p>
    </div>
  )
}
