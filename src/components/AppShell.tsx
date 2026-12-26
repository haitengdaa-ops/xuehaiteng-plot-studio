import { useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { FlaskConical } from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import { ThemeToggle } from './ThemeToggle'
import { UserAdminModal } from './UserAdminModal'

const LINKS = [
  { to: '/', label: '首页', end: true },
  { to: '/templates', label: '模板中心' },
  { to: '/studio', label: '绘图工作台' },
  { to: '/colors', label: '配色实验室' },
  { to: '/specs', label: '导出与规范' },
]

export function AppShell() {
  const location = useLocation()
  const navigate = useNavigate()
  const auth = useAuth()
  const studio = location.pathname.startsWith('/studio')
  const [adminOpen, setAdminOpen] = useState(false)

  return (
    <div className={studio ? 'app-shell studio-mode' : 'app-shell'}>
      <header className="topbar">
        <NavLink to="/" className="brand">
          <span className="brand-mark">
            <FlaskConical size={15} />
          </span>
          <strong>薛海腾绘图室</strong>
        </NavLink>
        <nav>
          {LINKS.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              className={({ isActive }) => (isActive ? 'active' : '')}
            >
              {link.label}
            </NavLink>
          ))}
        </nav>
        <div className="topbar-action">
          <ThemeToggle />
          <span className="user-pill" data-testid="user-pill">{auth.user}</span>
          {auth.role === 'admin' && (
            <>
              <span className="admin-pill" data-testid="admin-badge">管理员</span>
              <button type="button" className="admin-manage-btn" data-testid="user-admin-btn" onClick={() => setAdminOpen(true)}>
                用户管理
              </button>
            </>
          )}
          <button
            type="button"
            className="logout-btn"
            data-testid="logout-btn"
            onClick={() => {
              auth.logout()
              navigate('/', { replace: true })
            }}
          >
            退出
          </button>
          <NavLink to="/studio">开始绘图</NavLink>
        </div>
      </header>
      <main>
        <Outlet />
      </main>
      <footer className="site-footer">纯浏览器运行 · 数据保存在本机 · 适用于 SCI 与中文核心期刊投稿排版</footer>
      {adminOpen && auth.role === 'admin' && <UserAdminModal onClose={() => setAdminOpen(false)} />}
    </div>
  )
}
