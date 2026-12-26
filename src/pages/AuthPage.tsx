import { useState, type FormEvent } from 'react'
import { Eye, EyeOff, FlaskConical } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { ThemeToggle } from '../components/ThemeToggle'
import { useAuth } from '../auth/AuthContext'
import { validatePassword, validateUsername } from '../auth/accounts'

export function AuthPage() {
  const auth = useAuth()
  const navigate = useNavigate()
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    const nameError = validateUsername(username)
    if (nameError) {
      setError(nameError)
      return
    }
    const passwordError = validatePassword(password)
    if (passwordError) {
      setError(passwordError)
      return
    }
    if (mode === 'register' && password !== confirm) {
      setError('两次输入的密码不一致')
      return
    }
    setBusy(true)
    try {
      if (mode === 'register') await auth.register(username, password)
      else await auth.login(username, password)
      navigate('/studio', { replace: true })
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '操作失败')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-screen">
      <div className="auth-theme">
        <ThemeToggle />
      </div>
      <form className="auth-card" onSubmit={(event) => void submit(event)}>
        <div className="auth-brand">
          <span className="brand-mark">
            <FlaskConical size={16} />
          </span>
          <div>
            <strong>薛海腾绘图室</strong>
            <p>科研绘图工作台</p>
          </div>
        </div>
        <div className="auth-tabs" role="tablist" aria-label="登录或注册">
          <button type="button" className={mode === 'login' ? 'active' : ''} onClick={() => { setMode('login'); setError('') }}>
            登录
          </button>
          <button type="button" className={mode === 'register' ? 'active' : ''} onClick={() => { setMode('register'); setError('') }}>
            注册
          </button>
        </div>
        <label>
          账号
          <input
            value={username}
            autoComplete="username"
            data-testid="auth-username"
            onChange={(event) => setUsername(event.target.value)}
          />
        </label>
        <label>
          密码
          <span className="auth-password">
            <input
              type={showPassword ? 'text' : 'password'}
              value={password}
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              data-testid="auth-password"
              onChange={(event) => setPassword(event.target.value)}
            />
            <button type="button" className="icon-quiet" aria-label={showPassword ? '隐藏密码' : '显示密码'} onClick={() => setShowPassword((value) => !value)}>
              {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </span>
        </label>
        {mode === 'register' && (
          <label>
            确认密码
            <input
              type={showPassword ? 'text' : 'password'}
              value={confirm}
              autoComplete="new-password"
              data-testid="auth-confirm"
              onChange={(event) => setConfirm(event.target.value)}
            />
          </label>
        )}
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button type="submit" className="primary auth-submit" disabled={busy} data-testid="auth-submit">
          {busy ? '请稍候…' : mode === 'register' ? '注册并进入' : '登录'}
        </button>
        <p className="auth-note">账号数据加密保存在当前浏览器本地</p>
      </form>
    </div>
  )
}
