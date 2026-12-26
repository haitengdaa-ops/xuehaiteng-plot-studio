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
        <p className="eyebrow">科研绘图工作台</p>
        <h1>薛海腾绘图室</h1>
        <p className="lead">面向学术论文与工程评价的在线科研绘图工作台</p>
        <p className="hero-copy">在浏览器中编辑数据、套用期刊样式，并导出出版级图件与 Python 复现代码。</p>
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
          <h2>论文同款</h2>
          <p>图 4.15 与图 4.16 拆成四张单图，修改数据后即时重算。</p>
        </div>
        <div className="card-grid two">
          {featured.map((template) => (
            <article key={template.id} className="card">
              <span className="tag">{template.paperFigure}</span>
              <h3>{template.name}</h3>
              <p>{template.summary}</p>
              <button
                type="button"
                className="card-action"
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
          <h2>三步出图</h2>
        </div>
        <ol className="steps-strip">
          <li>
            <strong>选择模板</strong>
            <span>从 14 个科研模板载入示例数据。</span>
          </li>
          <li>
            <strong>编辑与排版</strong>
            <span>改表格、套用期刊预设与配色。</span>
          </li>
          <li>
            <strong>导出复现</strong>
            <span>导出 PNG、SVG，并复制 Matplotlib 代码。</span>
          </li>
        </ol>
      </section>

      {studio.projects.length > 0 && (
        <section>
          <div className="section-head">
            <h2>最近项目</h2>
            <button type="button" className="text-btn" onClick={() => studio.resetAll()}>
              清空本地记录
            </button>
          </div>
          <div className="card-grid">
            {studio.projects.map((project) => (
              <article key={project.id} className="card">
                <h3>{project.name}</h3>
                <p>{new Date(project.updatedAt).toLocaleString('zh-CN')}</p>
                <button
                  type="button"
                  className="card-action"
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
        </section>
      )}
    </div>
  )
}
