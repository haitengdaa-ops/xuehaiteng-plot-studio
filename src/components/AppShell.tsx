import { NavLink, Outlet } from 'react-router-dom'
import { BookOpen, FlaskConical, LayoutTemplate, Palette, PenLine } from 'lucide-react'

const LINKS = [
  { to: '/templates', label: '模板中心', icon: LayoutTemplate },
  { to: '/studio', label: '绘图工作台', icon: PenLine },
  { to: '/colors', label: '科研配色实验室', icon: Palette },
  { to: '/specs', label: '技术规范与 Python 导出', icon: BookOpen },
]

export function AppShell() {
  return (
    <div className="app-shell">
      <header className="topbar">
        <NavLink to="/" className="brand">
          <span className="brand-mark">
            <FlaskConical size={18} />
          </span>
          <span>
            <strong>薛海腾绘图室</strong>
            <small>面向学术论文与工程评价的在线科研绘图工作台</small>
          </span>
        </NavLink>
        <nav>
          {LINKS.map((link) => {
            const Icon = link.icon
            return (
              <NavLink key={link.to} to={link.to} className={({ isActive }) => (isActive ? 'active' : '')}>
                <Icon size={15} />
                {link.label}
              </NavLink>
            )
          })}
        </nav>
      </header>
      <main>
        <Outlet />
      </main>
      <footer className="site-footer">
        纯浏览器运行 · 数据保存在本机 · 适用于 SCI 与中文核心期刊投稿排版
      </footer>
    </div>
  )
}
