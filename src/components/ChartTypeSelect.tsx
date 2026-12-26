import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, Search } from 'lucide-react'
import { CATEGORIES, TEMPLATES, templateById } from '../data/templates'
import { TEMPLATE_ICONS } from '../data/templateIcons'
import type { TemplateId } from '../types'

type Props = {
  value: TemplateId
  onChange: (id: TemplateId) => void
}

type MenuBox = {
  top: number
  left: number
  width: number
  maxHeight: number
}

function menuBoxFor(trigger: HTMLElement): MenuBox {
  const rect = trigger.getBoundingClientRect()
  const width = Math.min(Math.max(rect.width, 420), window.innerWidth - 24)
  const left = Math.min(Math.max(12, rect.left), window.innerWidth - width - 12)
  const spaceBelow = window.innerHeight - rect.bottom - 12
  const spaceAbove = rect.top - 12
  const openUp = spaceBelow < 280 && spaceAbove > spaceBelow
  const maxHeight = Math.max(220, Math.min(520, openUp ? spaceAbove - 8 : spaceBelow - 8))
  const top = openUp ? Math.max(12, rect.top - maxHeight - 6) : rect.bottom + 6
  return { top, left, width, maxHeight }
}

export function ChartTypeSelect({ value, onChange }: Props) {
  const current = templateById(value)
  const Icon = TEMPLATE_ICONS[current.id]
  const listId = useId()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [box, setBox] = useState<MenuBox | null>(null)

  const groups = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return CATEGORIES.filter((category) => category.id !== 'all')
      .map((category) => ({
        ...category,
        items: TEMPLATES.filter((template) => {
          if (template.category !== category.id) return false
          if (!needle) return true
          return [template.name, template.summary, template.categoryName, template.paperFigure ?? '']
            .join(' ')
            .toLowerCase()
            .includes(needle)
        }),
      }))
      .filter((group) => group.items.length > 0)
  }, [query])

  useEffect(() => {
    if (!open) return
    const place = () => {
      if (triggerRef.current) setBox(menuBoxFor(triggerRef.current))
    }
    place()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setOpen(false)
        triggerRef.current?.focus()
      }
    }
    const onPointer = (event: MouseEvent) => {
      const target = event.target as Node
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return
      setOpen(false)
    }
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onPointer)
    const focusTimer = window.setTimeout(() => searchRef.current?.focus(), 0)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onPointer)
      window.clearTimeout(focusTimer)
    }
  }, [open])

  const choose = (id: TemplateId) => {
    if (id !== value) onChange(id)
    setOpen(false)
    setQuery('')
    triggerRef.current?.focus()
  }

  return (
    <div className="chart-type">
      <button
        ref={triggerRef}
        type="button"
        className={open ? 'chart-type-trigger open' : 'chart-type-trigger'}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        data-testid="chart-type-trigger"
        onClick={() => {
          setQuery('')
          setOpen((currentOpen) => !currentOpen)
        }}
      >
        <span className="chart-type-prefix">绘图类型</span>
        <span className="chart-type-icon" aria-hidden="true">
          <Icon size={15} />
        </span>
        <span className="chart-type-name">{current.name}</span>
        <span className="chart-type-pill">{current.categoryName}</span>
        <ChevronDown size={15} className="chart-type-chevron" aria-hidden="true" />
      </button>

      {open && box
        ? createPortal(
            <div
              ref={menuRef}
              id={listId}
              className="chart-type-menu"
              role="listbox"
              aria-label="绘图类型"
              data-testid="chart-type-menu"
              style={{ top: box.top, left: box.left, width: box.width, maxHeight: box.maxHeight }}
            >
              <label className="chart-type-search">
                <Search size={14} aria-hidden="true" />
                <input
                  ref={searchRef}
                  type="search"
                  value={query}
                  placeholder="搜索绘图类型…"
                  aria-label="搜索绘图类型"
                  onChange={(event) => setQuery(event.target.value)}
                />
              </label>
              <div className="chart-type-list">
                {groups.length === 0 ? (
                  <p className="chart-type-empty">没有匹配的绘图类型</p>
                ) : (
                  groups.map((group) => (
                    <div key={group.id} className="chart-type-group">
                      <div className="chart-type-group-label">{group.name}</div>
                      {group.items.map((template) => {
                        const ItemIcon = TEMPLATE_ICONS[template.id]
                        const active = template.id === value
                        return (
                          <button
                            key={template.id}
                            type="button"
                            role="option"
                            aria-selected={active}
                            className={active ? 'chart-type-option active' : 'chart-type-option'}
                            data-template-id={template.id}
                            onClick={() => choose(template.id)}
                          >
                            <span className="chart-type-option-icon" aria-hidden="true">
                              <ItemIcon size={15} />
                            </span>
                            <span className="chart-type-option-copy">
                              <strong>{template.name}</strong>
                              <span>{template.paperFigure ? `${template.paperFigure} · ${template.summary}` : template.summary}</span>
                            </span>
                            {active ? <Check size={15} className="chart-type-check" aria-hidden="true" /> : <span />}
                          </button>
                        )
                      })}
                    </div>
                  ))
                )}
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  )
}
