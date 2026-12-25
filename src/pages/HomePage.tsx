import { Link, useNavigate } from 'react-router-dom'
import { TEMPLATES } from '../data/templates'
import { useStudio } from '../state/StudioContext'

export function HomePage() {
  const studio = useStudio()
  const navigate = useNavigate()
  const featured = TEMPLATES.filter((template) => template.category === 'paper')

  return (
    <div className="page home-page">
      <section className="hero">
        <p className="eyebrow">Academic figure studio</p>
        <h1>薛海腾绘图室</h1>
        <p className="lead">面向学术论文与工程评价的在线科研绘图工作台</p>
        <p className="hero-copy">
          在浏览器中完成数据编辑、科研配色、出版级导出与 Python 复现。内置论文第 4.4 节
          E-CRITIC-TOPSIS 真实实验数据，修改表格后即时重算综合指数、Fisher-Jenks 阈值与 GVF。
        </p>
        <div className="hero-actions">
          <Link className="primary" to="/studio">
            进入绘图工作台
          </Link>
          <Link className="ghost" to="/templates">
            浏览模板中心
          </Link>
        </div>
      </section>

      <section>
        <div className="section-head">
          <h2>论文同款专区</h2>
          <p>对应《周期变流注氮驱替含瓦斯煤体实验研究》图 4.15 与图 4.16。</p>
        </div>
        <div className="card-grid two">
          {featured.map((template) => (
            <article key={template.id} className="card">
              <span className="tag">{template.paperFigure}</span>
              <h3>{template.name}</h3>
              <p>{template.summary}</p>
              <button
                type="button"
                onClick={() => {
                  studio.loadTemplate(template.id)
                  navigate('/studio')
                }}
              >
                载入模板
              </button>
            </article>
          ))}
        </div>
      </section>

      <section>
        <div className="section-head">
          <h2>工作流程</h2>
        </div>
        <ol className="steps">
          <li>从模板中心选择图表类型并一键载入示例数据。</li>
          <li>在可编辑表格中改数、增删行列，或从 Excel 粘贴 CSV/TSV。</li>
          <li>按 Nature / Science / IEEE / 中文核心预设调整字体、刻度与栏宽。</li>
          <li>导出 300/600 dpi PNG、SVG，并复制对应 Matplotlib 代码。</li>
        </ol>
      </section>

      <section>
        <div className="section-head">
          <h2>最近项目</h2>
          <button type="button" className="text-btn" onClick={() => studio.resetAll()}>
            清空本地记录
          </button>
        </div>
        {studio.projects.length === 0 ? (
          <p className="muted">尚无保存的项目。在工作台中点击“保存项目”后会出现在这里。</p>
        ) : (
          <div className="card-grid">
            {studio.projects.map((project) => (
              <article key={project.id} className="card compact">
                <h3>{project.name}</h3>
                <p>{new Date(project.updatedAt).toLocaleString('zh-CN')}</p>
                <button
                  type="button"
                  onClick={() => {
                    studio.openProject(project.id)
                    navigate('/studio')
                  }}
                >
                  打开
                </button>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
