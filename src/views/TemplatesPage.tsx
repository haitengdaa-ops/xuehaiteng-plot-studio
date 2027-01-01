import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CATEGORIES, TEMPLATES } from '../data/templates'
import { TEMPLATE_ICONS } from '../data/templateIcons'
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
    <div className="page templates-page">
      <div className="section-head">
        <div>
          <h1>模板中心</h1>
          <p>{TEMPLATES.length} 个可交互模板，载入后可拖动、编辑图标题，切换横排/竖排并导出。</p>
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
          const Icon = TEMPLATE_ICONS[template.id]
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
