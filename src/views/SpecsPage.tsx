import { downloadText } from '../data/csv'
import { buildPythonCode } from '../export/pythonCode'
import { useStudio } from '../state/StudioContext'

export function SpecsPage() {
  const studio = useStudio()
  const code = buildPythonCode(studio.templateId, studio.sheet, studio.style, studio.stages, {
    evaluation: studio.evaluation,
    winrate: studio.winrate,
    sampleCount: studio.usePresetWinrate ? 20000 : studio.sampleCount,
  })

  return (
    <div className="page specs-page">
      <div className="section-head">
        <div>
          <h1>导出与规范</h1>
          <p>栏宽、分辨率、字体与可复现要求。</p>
        </div>
      </div>

      <div className="spec-grid">
        <article className="card">
          <h3>栏宽与分辨率</h3>
          <ul>
            <li>单栏常用 8.5 cm，双栏常用 17.5 cm。</li>
            <li>线稿与组合图建议 600 dpi，照片类 300 dpi 起步。</li>
            <li>优先导出 SVG，再在 Word、LaTeX 或 Illustrator 中排版。</li>
          </ul>
        </article>
        <article className="card">
          <h3>字体与刻度</h3>
          <ul>
            <li>Nature / Science 预设使用无衬线字体与内向刻度。</li>
            <li>IEEE 与中文核心预设使用衬线字体，中文回退到宋体风格。</li>
            <li>坐标轴保留单位，图例避免遮挡数据。</li>
          </ul>
        </article>
        <article className="card">
          <h3>E-CRITIC-TOPSIS 计算约定</h3>
          <ul>
            <li>改进 CRITIC 以 |r| 度量冲突性，样本标准差 ddof = 1。</li>
            <li>经济约束：GPR &gt; 0 时 Φ = 1，否则 Φ = exp(GPR / G0)。</li>
            <li>盈利区 Fisher-Jenks k = 3，亏损区 k = 2，阈值取相邻簇中点。</li>
            <li>默认图使用论文脚本的 20,000 次蒙特卡洛胜率；数据改动后可前端重抽样。</li>
          </ul>
        </article>
        <article className="card">
          <h3>开源技术致谢</h3>
          <ul>
            <li>SciencePlots：期刊排版与配色规范参考。</li>
            <li>Apache ECharts 与 Plotly.js：交互绘图与导出。</li>
            <li>sci-figure-gallery：图表分类体系参考。</li>
          </ul>
        </article>
      </div>

      <section className="card">
        <div className="section-head">
          <div>
            <h2>当前模板的 Python 复现代码</h2>
          </div>
          <div className="hero-actions">
            <button type="button" onClick={() => void navigator.clipboard.writeText(code)}>
              复制代码
            </button>
            <button type="button" onClick={() => downloadText(`${studio.templateId}.py`, code)}>
              下载 .py
            </button>
            <a className="download-link" href="./e_critic_topsis_eval.py" download>
              下载完整计算脚本
            </a>
          </div>
        </div>
        <pre className="code-block">{code}</pre>
      </section>
    </div>
  )
}
