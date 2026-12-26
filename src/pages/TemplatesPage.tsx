import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Activity,
  Box,
  ChartScatter,
  GitBranch,
  Grid3x3,
  Hexagon,
  LineChart,
  Radar,
  Rows3,
  Sigma,
} from 'lucide-react'
import { CATEGORIES, TEMPLATES } from '../data/templates'
import { useStudio } from '../state/StudioContext'
import type { CategoryId, TemplateId } from '../types'

const ICONS: Record<TemplateId, typeof Activity> = {
  'e-critic-heatmap': Grid3x3,
  'critic-mc-weights': Rows3,
  'grouped-bar-error': Sigma,
  'multi-line-ci': LineChart,
  'dual-axis': Activity,
  'box-scatter': Box,
  'kde-hist': ChartScatter,
  'corr-heatmap': Grid3x3,
  'bubble-regression': ChartScatter,
  radar: Radar,
  sankey: GitBranch,
  'surface-3d': Hexagon,
}

export function TemplatesPage() {
  const [category, setCategory] = useState<CategoryId | 'all'>('all')
  const studio = useStudio()
  const navigate = useNavigate()
  const list = useMemo(
    () => TEMPLATES.filter((template) => category === 'all' || template.category === category),
    [category],
  )

  return (
    <div className="page templates-page">
      <div className="section-head">
        <div>
          <h1>模板中心</h1>
          <p>12 个可交互模板，载入后即可改数、重绘与导出。</p>
        </div>
      </div>
      <div className="chips">
        {CATEGORIES.map((item) => (
          <button
            key={item.id}
            type="button"
            className={category === item.id ? 'active' : ''}
            onClick={() => setCategory(item.id)}
          >
            {item.name}
          </button>
        ))}
      </div>
      <div className="card-grid" style={{ marginTop: 16 }}>
        {list.map((template) => {
          const Icon = ICONS[template.id]
          return (
            <article key={template.id} className="card">
              <div className="preview-mark">
                <Icon size={22} />
              </div>
              <span className="tag">{template.paperFigure ?? template.categoryName}</span>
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
                一键载入
              </button>
            </article>
          )
        })}
      </div>
    </div>
  )
}
