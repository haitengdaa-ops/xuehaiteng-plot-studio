import { TEMPLATES } from '../data/templates'
import { Link, useNavigate } from 'react-router-dom'
import { Calculator, LineChart } from 'lucide-react'
import { useStudio } from '../state/StudioContext'

export function HomePage() {
  const studio = useStudio()
  const navigate = useNavigate()

  return (
    <div className="page home-page">
      <section className="workspace-hero">
        <p className="eyebrow">工作台主页</p>
        <h1>选择工作区</h1>
        <p className="hero-copy">登录后可在科研绘图与模型计算之间切换。两个工作区共用当前浏览器中的论文数据。</p>
      </section>

      <section className="portal-grid" aria-label="绘图与计算">
        <Link className="portal-card" to="/studio" data-testid="portal-plot">
          <span className="portal-kicker">绘图</span>
          <span className="portal-icon">
            <LineChart size={22} />
          </span>
          <h2>科研绘图</h2>
          <p>{TEMPLATES.length} 个独立科研模板、期刊预设、四边轴线与刻度，以及 300/600 dpi PNG、SVG 和 Python 导出。</p>
          <span className="portal-action">进入绘图</span>
        </Link>
        <Link className="portal-card" to="/compute" data-testid="portal-compute">
          <span className="portal-kicker">计算</span>
          <span className="portal-icon">
            <Calculator size={22} />
          </span>
          <h2>模型计算</h2>
          <p>颗粒煤填充床微纳双孔扩散 N₂-ECBM，以及 E-CRITIC-TOPSIS 综合评价、Fisher-Jenks 分级与蒙特卡洛。</p>
          <span className="portal-action">进入计算</span>
        </Link>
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
