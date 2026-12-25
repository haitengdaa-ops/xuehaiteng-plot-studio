import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CATEGORIES, TEMPLATES } from '../data/templates'
import { useStudio } from '../state/StudioContext'
import type { CategoryId } from '../types'

export function TemplatesPage() {
  const [category, setCategory] = useState<CategoryId | 'all'>('all')
  const studio = useStudio()
  const navigate = useNavigate()
  const list = useMemo(
    () => TEMPLATES.filter((template) => category === 'all' || template.category === category),
    [category],
  )

  return (
    <div className="page">
      <div className="section-head">
        <h1>模板中心</h1>
        <p>12 个可交互科研模板，全部使用真实或合理示例数据，载入后即可改数、重绘与导出。</p>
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
      <div className="card-grid">
        {list.map((template) => (
          <article key={template.id} className="card">
            <span className="tag">{template.paperFigure ?? template.categoryName}</span>
            <h3>{template.name}</h3>
            <p>{template.summary}</p>
            <button
              type="button"
              onClick={() => {
                studio.loadTemplate(template.id)
                navigate('/studio')
              }}
            >
              一键载入
            </button>
          </article>
        ))}
      </div>
    </div>
  )
}
