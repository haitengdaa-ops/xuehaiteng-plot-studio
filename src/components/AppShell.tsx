import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { FlaskConical } from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import { ThemeToggle } from './ThemeToggle'
import { UserAdminModal } from './UserAdminModal'

const LINKS = [
  { to: '/', label: '首页', end: true, primary: false },
  { to: '/studio', label: '绘图', end: false, primary: true },
  { to: '/compute', label: '计算', end: false, primary: true },
  { to: '/templates', label: '模板库', end: false, primary: false },
  { to: '/colors', label: '配色', end: false, primary: false },
  { to: '/specs', label: '规范', end: false, primary: false },
]

export function AppShell() {
  const location = useLocation()
  const navigate = useNavigate()
  const auth = useAuth()
  const studio = location.pathname.startsWith('/studio')
  const workspace = studio || location.pathname.startsWith('/compute')
  const [adminOpen, setAdminOpen] = useState(false)
  const stackRef = useRef<string[]>([])
  const skipPushRef = useRef(false)

  useEffect(() => {
    const path = location.pathname
    if (skipPushRef.current) {
      skipPushRef.current = false
      return
    }
    const stack = stackRef.current
    if (stack[stack.length - 1] !== path) stackRef.current = [...stack, path]
  }, [location.pathname])

  const goBack = () => {
    const stack = stackRef.current
    const previous = stack.length >= 2 ? stack[stack.length - 2] : '/'
    stackRef.current = stack.slice(0, -1)
    skipPushRef.current = true
    navigate(previous || '/', { replace: true })
  }

  return (
    <div className={studio ? 'app-shell studio-mode' : 'app-shell'}>
      <header className="topbar">
        <div className="topbar-lead">
          {workspace && (
            <button type="button" className="back-btn" data-testid="back-btn" onClick={goBack}>
              ← 返回上一级
            </button>
          )}
          <NavLink to="/" className="brand" data-testid="brand-home">
            <span className="brand-mark">
              <FlaskConical size={15} />
            </span>
            <strong>薛海腾绘图室</strong>
          </NavLink>
        </div>
        <nav>
          {LINKS.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              data-testid={link.to === '/studio' ? 'nav-plot' : link.to === '/compute' ? 'nav-compute' : undefined}
              className={({ isActive }) => `${link.primary ? 'workspace-link' : ''}${isActive ? ' active' : ''}`.trim()}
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
              void auth.logout().then(() => navigate('/', { replace: true }))
            }}
          >
            退出
          </button>
        </div>
      </header>
      <main>
        <Outlet />
      </main>
      <footer className="site-footer">账号与已保存作品存放在服务器 · 绘图计算在浏览器完成 · 适用于 SCI 与中文核心期刊投稿排版</footer>
      {adminOpen && auth.role === 'admin' && <UserAdminModal onClose={() => setAdminOpen(false)} />}
    </div>
  )
}
