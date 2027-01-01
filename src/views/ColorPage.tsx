import { useState } from 'react'
import { COLOR_RULES, DIVERGING, PALETTES, applyBuiltinPalette, applyCustomPalette } from '../theme/palettes'
import { useStudio } from '../state/StudioContext'

export function ColorPage() {
  const studio = useStudio()
  const [copied, setCopied] = useState('')
  const [name, setName] = useState('我的配色')
  const [colors, setColors] = useState('#1F4E79, #2E8B57, #E69F00, #D55E00, #7570B3')

  const copy = async (text: string) => {
    await navigator.clipboard.writeText(text)
    setCopied(text)
    window.setTimeout(() => setCopied(''), 1200)
  }

  return (
    <div className="page">
      <div className="section-head">
        <div>
          <h1>配色实验室</h1>
          <p>点击色块复制原始色码，或把方案应用到当前图。自动系列色会针对白色画布增强可见性；连续色阶保留原色。</p>
        </div>
      </div>

      <div className="rule-box">
        <h2>学术用色规范</h2>
        <ul>
          {COLOR_RULES.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
      </div>

      <div className="palette-list">
        {PALETTES.map((palette) => (
          <article key={palette.id} className="palette-card">
            <div className="palette-head">
              <div>
                <h3>{palette.name}</h3>
                <p>{palette.note}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  studio.setStyle(applyBuiltinPalette(studio.style,palette.id))
                }}
              >
                应用到当前图
              </button>
            </div>
            <div className="swatches">
              {palette.colors.map((color) => (
                <button key={color} type="button" className="swatch" onClick={() => void copy(color)}>
                  <span style={{ background: color }} />
                  <code>{copied === color ? '已复制' : color}</code>
                </button>
              ))}
            </div>
          </article>
        ))}

        <article className="palette-card">
          <h3>发散色阶 RdBu / PuOr</h3>
          <p>用于相关系数等有明确中点的矩阵图。</p>
          {(['RdBu', 'PuOr'] as const).map((nameKey) => (
            <div key={nameKey} className="swatches">
              {DIVERGING[nameKey].map((color) => (
                <button key={color} type="button" className="swatch" onClick={() => void copy(color)}>
                  <span style={{ background: color }} />
                  <code>{color}</code>
                </button>
              ))}
            </div>
          ))}
        </article>
      </div>

      <section className="card">
        <h3>自定义配色</h3>
        <p>保存后写入浏览器本地，可在后续项目中继续使用。</p>
        <div className="custom-palette">
          <input value={name} onChange={(event) => setName(event.target.value)} />
          <input value={colors} onChange={(event) => setColors(event.target.value)} />
          <button
            type="button"
            onClick={() => {
              const list = colors
                .split(/[,\s]+/)
                .map((item) => item.trim())
                .filter((item) => /^#?[0-9a-fA-F]{6}$/.test(item))
                .map((item) => (item.startsWith('#') ? item : `#${item}`))
              if (list.length < 2) return
              studio.addPalette({ id: `custom-${Date.now()}`, name, colors: list })
            }}
          >
            保存自定义配色
          </button>
        </div>
        {studio.palettes.length > 0 && (
          <ul className="saved-palettes">
            {studio.palettes.map((palette) => (
              <li key={palette.id}>
                <strong>{palette.name}</strong>
                <span>{palette.colors.join('  ')}</span><button type="button" onClick={()=>studio.setStyle(applyCustomPalette(studio.style,palette))}>应用到当前图</button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
