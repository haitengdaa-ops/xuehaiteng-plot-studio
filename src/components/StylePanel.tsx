import { useState } from 'react'
import { Type, Grid2X2, BookOpen, Palette, List, Shapes, Ruler } from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import { PaletteControls } from './PaletteControls'
import { clearFontDefault, loadFontDefault, saveFontDefault } from '../theme/fontDefault'
import { FONT_FAMILIES, FONT_SIZE_MAX, FONT_SIZE_MIN, FONT_SIZE_PRESETS, withFontSize } from '../theme/fonts'
import { SIZE_PRESETS, STYLE_PRESETS, applyPreset, isCartesianTemplate, patchAxisTicks, resolveAxisTicks } from '../theme/presets'
import { GraphicStyleControls } from './GraphicStylePopover'
import { LineStyleControls } from './LineStyleControls'
import { ChartStyleControls } from './ChartStyleControls'
import { chartFamily, familyTitle } from '../charts/chartStyles'
import { LegendLayoutControls } from './LegendLayoutControls'
import { TitleLayoutControls } from './TitleLayoutControls'
import type { FigureStyle, CustomPalette, Sheet, StylePresetId, TemplateId, TickMode, AxisSide } from '../types'

type Props = {
  style: FigureStyle
  templateId: TemplateId
  onChange: (style: FigureStyle) => void
  palettes?: CustomPalette[]
  onAddPalette?: (palette:CustomPalette)=>void
  sheet?: Sheet
  onSheetChange?: (sheet: Sheet) => void
}

const TICK_MODES: { id: TickMode; name: string }[] = [
  { id: 'in', name: '向内' },
  { id: 'out', name: '向外' },
  { id: 'none', name: '无' },
]

export function StylePanel({ style, templateId, onChange, palettes=[], onAddPalette, sheet, onSheetChange }: Props) {
  const auth = useAuth()
  const [fontStatus, setFontStatus] = useState('')
  const [hasFontDefault, setHasFontDefault] = useState(() => Boolean(auth.user && loadFontDefault(auth.user)))
  const set = <K extends keyof FigureStyle>(key: K, value: FigureStyle[K]) => {
    onChange({ ...style, [key]: value })
  }
  const cartesian = isCartesianTemplate(templateId)
  const [tickSide, setTickSide] = useState<AxisSide>('bottom')
  const ticks = resolveAxisTicks(style,tickSide)

  return (
    <div className="style-panel">
      {templateId === 'multi-line-ci' && sheet && onSheetChange && (
        <details className="style-section" open>
          <summary><Shapes size={14} aria-hidden="true"/> <span>折线样式</span></summary>
          <div className="section-body"><LineStyleControls style={style} sheet={sheet} onChange={onChange} onSheetChange={onSheetChange} /></div>
        </details>
      )}
      {templateId !== 'multi-line-ci' && (
        <details className="style-section" open>
          <summary><Shapes size={14} aria-hidden="true"/> <span>{familyTitle(chartFamily(templateId))}</span></summary>
          <div className="section-body"><ChartStyleControls style={style} templateId={templateId} sheet={sheet} onChange={onChange} onSheetChange={onSheetChange} /></div>
        </details>
      )}

      <details className="style-section" open>
        <summary><Palette size={14} aria-hidden="true"/> <span>科研配色</span></summary>
        <div className="section-body"><PaletteControls style={style} templateId={templateId} palettes={palettes} onChange={onChange} onAddPalette={onAddPalette}/></div>
      </details>
      <details className="style-section" open>
        <summary><Type size={14} aria-hidden="true"/> <span>字体与数字格式</span></summary>
        <div className="section-body">
          <label>全图默认小数位<select data-testid="figure-decimals" value={style.numberDecimals??2} onChange={e=>set('numberDecimals',e.target.value==='auto'?'auto':Number(e.target.value) as 0|1|2|3|4)}><option value="auto">自动</option>{[0,1,2,3,4].map(n=><option key={n} value={n}>{n} 位</option>)}</select></label>
          <small className="rule-note">仅调整数字显示；单独设置的刻度/数据标签精度优先，分类名称保持原样。</small>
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
          <div className="font-default-row">
            <button
              type="button"
              data-testid="save-font-default"
              onClick={() => {
                if (!auth.user) return
                saveFontDefault(auth.user, { fontFamily: style.fontFamily, fontSize: style.fontSize })
                setHasFontDefault(true)
                setFontStatus('已设为默认')
              }}
            >
              设为默认
            </button>
            <button
              type="button"
              data-testid="restore-font-default"
              disabled={!hasFontDefault}
              onClick={() => {
                if (!auth.user) return
                clearFontDefault(auth.user)
                const preset = STYLE_PRESETS[style.preset]
                onChange(withFontSize({ ...style, fontFamily: preset.fontFamily }, preset.fontSize))
                setHasFontDefault(false)
                setFontStatus('已恢复内置')
              }}
            >
              恢复内置
            </button>
          </div>
          {fontStatus && <p className="inspector-hint" data-testid="font-default-status">{fontStatus}</p>}
        </div>
      </details>

      <details className="style-section" open>
        <summary><Grid2X2 size={14} aria-hidden="true"/> <span>坐标框线与刻度</span></summary>
        <div className="section-body">
          {cartesian ? (
            <>
              <div className="axis-block">
                <span>四边框线</span>
                <div className="spine-row">
                  {([
                    ['top', '上'],
                    ['bottom', '下'],
                    ['left', '左'],
                    ['right', '右'],
                  ] as const).map(([side, label]) => (
                    <button
                      key={side}
                      type="button"
                      data-testid={`spine-${side}`}
                      className={style.spines[side] ? 'active' : ''}
                      aria-pressed={style.spines[side]}
                      onClick={() => set('spines', { ...style.spines, [side]: !style.spines[side] })}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="axis-block">
                <span>选择坐标轴（独立刻度）</span>
                <div className="spine-row" role="group" aria-label="选择坐标轴">
                  {([['top','上'],['bottom','下'],['left','左'],['right','右']] as const).map(([side,label]) => (
                    <button key={side} type="button" data-testid={`tick-side-${side}`}
                      aria-pressed={tickSide===side} className={tickSide===side?'active':''}
                      onClick={()=>setTickSide(side)}>{label}</button>
                  ))}
                </div>
                <small className="inspector-hint">只修改选中的轴。若该边框线关闭，开启后可见刻度。</small>
              </div>
              <div className="axis-block">
                <span>主刻度</span>
                <div className="segmented">
                  {TICK_MODES.map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      data-testid={`major-tick-${mode.id}`}
                      className={ticks.major === mode.id ? 'active' : ''}
                      aria-pressed={ticks.major===mode.id}
                      onClick={() => onChange(patchAxisTicks(style,tickSide,{major:mode.id}))}
                    >
                      {mode.name}
                    </button>
                  ))}
                </div>
              </div>
              <div className="axis-block">
                <span>次刻度</span>
                <div className="segmented">
                  {TICK_MODES.map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      data-testid={`minor-tick-${mode.id}`}
                      className={ticks.minor === mode.id ? 'active' : ''}
                      aria-pressed={ticks.minor===mode.id}
                      onClick={() => onChange(patchAxisTicks(style,tickSide,{minor:mode.id}))}
                    >
                      {mode.name}
                    </button>
                  ))}
                </div>
              </div>
              {ticks.minor !== 'none' && (
                <label>
                  次刻度分段
                  <select
                    data-testid="minor-tick-split"
                    value={ticks.split}
                    onChange={(event) => onChange(patchAxisTicks(style,tickSide,{split:Number(event.target.value) as 2 | 4 | 5}))}
                  >
                    <option value={2}>2</option>
                    <option value={4}>4</option>
                    <option value={5}>5</option>
                  </select>
                </label>
              )}
              <div className="axis-block">
                <span>框线粗细</span>
                <div className="segmented">
                  {[1, 1.2, 1.5].map((width) => (
                    <button
                      key={width}
                      type="button"
                      className={style.axisLineWidth === width ? 'active' : ''}
                      onClick={() => set('axisLineWidth', width)}
                    >
                      {width.toFixed(1)}
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <p className="inspector-hint">当前图型无二维直角坐标轴</p>
          )}
        </div>
      </details>

      <details className="style-section" open>
        <summary><BookOpen size={14} aria-hidden="true"/> <span>期刊预设</span></summary>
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
        </div>
      </details>



      <details className="style-section" open>
        <summary><List size={14} aria-hidden="true"/> <span>图例与标题</span></summary>
        <div className="section-body">
          <TitleLayoutControls style={style} onChange={onChange} />
          <label>
            X 轴标签
            <input
              value={style.xlabel}
              onChange={(event) => onChange({ ...style, xlabel: event.target.value, showXAxisName: true })}
            />
          </label>
          <label>
            Y 轴标签
            <input
              value={style.ylabel}
              onChange={(event) => onChange({ ...style, ylabel: event.target.value, showYAxisName: true })}
            />
          </label>
          <label>
            右轴 / Z 轴标签
            <input value={style.y2label} onChange={(event) => set('y2label', event.target.value)} />
          </label>
          <div className="legend-style-section" data-testid="style-legend-section">
            <strong>图例</strong>
            {style.showLegend ? (
              <LegendLayoutControls style={style} onChange={onChange} />
            ) : (
              <p className="rule-note">图例已隐藏，勾选下方「图例」即可重新显示。</p>
            )}
          </div>
          <label>
            误差类型
            <select value={style.errorType} onChange={(event) => set('errorType', event.target.value as 'SD' | 'SE')}>
              <option value="SD">标准差 SD</option>
              <option value="SE">标准误 SE</option>
            </select>
          </label>
          <div className="checks" data-testid="style-checks">
            <label>
              <input type="checkbox" checked={style.showGrid} onChange={(event) => set('showGrid', event.target.checked)} />
              <span>网格线</span>
            </label>
            <label>
              <input
                type="checkbox"
                checked={style.showLegend}
                onChange={(event) => onChange({ ...style, showLegend: event.target.checked })}
              />
              <span>图例</span>
            </label>
            <label>
              <input
                type="checkbox"
                data-testid="style-show-labels"
                checked={style.showLabels}
                onChange={(event) => onChange({ ...style, showLabels: event.target.checked, showDataLabels: event.target.checked })}
              />
              <span>数值标签</span>
            </label>
            {templateId === 'grouped-bar-error' && (
              <label>
                <input
                  type="checkbox"
                  data-testid="style-show-significance"
                  checked={style.showSignificance !== false}
                  onChange={(event) => set('showSignificance', event.target.checked)}
                />
                <span>显著性标注</span>
              </label>
            )}
            {cartesian && (
              <>
                <label>
                  <input
                    type="checkbox"
                    data-testid="style-show-x-ticks"
                    checked={style.showXTicks !== false}
                    onChange={(event) => set('showXTicks', event.target.checked)}
                  />
                  <span>X 刻度数字</span>
                </label>
                <label>
                  <input
                    type="checkbox"
                    data-testid="style-show-y-ticks"
                    checked={style.showYTicks !== false}
                    onChange={(event) => set('showYTicks', event.target.checked)}
                  />
                  <span>Y 刻度数字</span>
                </label>
              </>
            )}
            <label>
              <input
                type="checkbox"
                checked={style.highlightCollinear}
                onChange={(event) => set('highlightCollinear', event.target.checked)}
              />
              <span>高亮 |r| ≥ 0.75</span>
            </label>
          </div>
        </div>
      </details>

      <details className="style-section" open>
        <summary><Shapes size={14} aria-hidden="true"/> <span>图形尺寸与样式</span></summary>
        <div className="section-body">
          <GraphicStyleControls style={style} onChange={onChange} />
        </div>
      </details>

      <details className="style-section">
        <summary><Ruler size={14} aria-hidden="true"/> <span>尺寸与分辨率</span></summary>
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
