import { useMemo, useState, type FormEvent } from 'react'
import { Eye, EyeOff, FlaskConical } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { ThemeToggle } from '../components/ThemeToggle'
import { useAuth } from '../auth/AuthContext'
import { ADMIN_USERNAME, validatePassword, validateUsername } from '../auth/accounts'
import { readLegacyOffer } from '../auth/legacy'

type AuthMode = 'login' | 'register' | 'admin'

export function AuthPage() {
  const auth = useAuth()
  const navigate = useNavigate()
  const legacy = useMemo(() => readLegacyOffer(), [])
  const [mode, setMode] = useState<AuthMode>('login')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [importName, setImportName] = useState(legacy.usernames[0] ?? '')
  const [importPassword, setImportPassword] = useState('')
  const [importError, setImportError] = useState('')
  const adminSetup = mode === 'admin' && !auth.adminReady && auth.canActivateAdmin
  const adminWaiting = mode === 'admin' && !auth.adminReady && !auth.canActivateAdmin
  const showImport = legacy.usernames.length > 0 || legacy.hasLocalAdmin

  const switchMode = (next: AuthMode) => {
    setMode(next)
    setError('')
    setPassword('')
    setConfirm('')
    if (next === 'admin') setUsername(ADMIN_USERNAME)
    else if (username === ADMIN_USERNAME) setUsername('')
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError('')
    if (mode !== 'admin') {
      const nameError = validateUsername(username)
      if (nameError) {
        setError(nameError)
        return
      }
    }
    const passwordError = validatePassword(password)
    if (passwordError) {
      setError(passwordError)
      return
    }
    if ((mode === 'register' || adminSetup) && password !== confirm) {
      setError('两次输入的密码不一致')
      return
    }
    if (adminWaiting) {
      setError('管理员尚未激活，请由应用所有者完成激活')
      return
    }
    setBusy(true)
    try {
      if (mode === 'register') await auth.register(username, password)
      else if (adminSetup) await auth.setupAdmin(password)
      else if (mode === 'admin') await auth.login(ADMIN_USERNAME, password, true)
      else await auth.login(username, password)
      navigate('/', { replace: true })
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '操作失败')
    } finally {
      setBusy(false)
    }
  }

  const submitImport = async (event: FormEvent) => {
    event.preventDefault()
    setImportError('')
    const nameError = validateUsername(importName)
    if (nameError) {
      setImportError(nameError)
      return
    }
    const passwordError = validatePassword(importPassword)
    if (passwordError) {
      setImportError(passwordError)
      return
    }
    setBusy(true)
    try {
      await auth.importAccount(importName, importPassword)
      navigate('/', { replace: true })
    } catch (reason) {
      setImportError(reason instanceof Error ? reason.message : '导入失败')
    } finally {
      setBusy(false)
    }
  }

  const submitLabel = busy
    ? '请稍候…'
    : mode === 'register'
      ? '注册并进入'
      : adminSetup
        ? '激活并进入管理员工作台'
        : mode === 'admin'
          ? '管理员登录'
          : '登录'

  return (
    <div className="auth-screen">
      <div className="auth-theme">
        <ThemeToggle />
      </div>
      <div className="auth-stack">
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
          <div className="auth-tabs" role="tablist" aria-label="登录、注册或管理员登录">
            <button type="button" data-testid="auth-tab-login" className={mode === 'login' ? 'active' : ''} onClick={() => switchMode('login')}>
              用户登录
            </button>
            <button type="button" data-testid="auth-tab-register" className={mode === 'register' ? 'active' : ''} onClick={() => switchMode('register')}>
              注册
            </button>
            <button type="button" data-testid="auth-tab-admin" className={mode === 'admin' ? 'active' : ''} onClick={() => switchMode('admin')}>
              管理员登录
            </button>
          </div>
          <label>
            账号
            <input
              value={mode === 'admin' ? ADMIN_USERNAME : username}
              autoComplete="username"
              readOnly={mode === 'admin'}
              data-testid="auth-username"
              onChange={(event) => setUsername(event.target.value)}
            />
          </label>
          <label>
            {adminSetup ? '设置管理员密码' : '密码'}
            <span className="auth-password">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                autoComplete={mode === 'register' || adminSetup ? 'new-password' : 'current-password'}
                data-testid="auth-password"
                onChange={(event) => setPassword(event.target.value)}
              />
              <button type="button" className="icon-quiet" aria-label={showPassword ? '隐藏密码' : '显示密码'} onClick={() => setShowPassword((value) => !value)}>
                {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </span>
          </label>
          {(mode === 'register' || adminSetup) && (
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
          {adminSetup && <p className="auth-note">管理员账号只能在服务器上激活一次。激活后，其他浏览器不能再次激活或注册该账号。</p>}
          {adminWaiting && <p className="auth-note">管理员尚未激活，请由应用所有者完成激活。</p>}
          {mode === 'admin' && auth.adminReady && <p className="auth-note">管理员已激活，请使用已设置的密码登录。</p>}
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button type="submit" className="primary auth-submit" disabled={busy || adminWaiting} data-testid="auth-submit">
            {submitLabel}
          </button>
          <p className="auth-note">账号保存在服务器，密码经加盐哈希后存储</p>
        </form>
        {showImport && (
          <form className="auth-card" data-testid="legacy-import" onSubmit={(event) => void submitImport(event)}>
            <strong>导入本机普通账号</strong>
            <p className="auth-note">检测到旧的浏览器本地账号。普通账号可以导入到服务器；管理员账号不会被自动信任，需要重新激活。</p>
            {legacy.usernames.length > 0 && (
              <>
                <label>
                  本机账号
                  <input
                    value={importName}
                    data-testid="import-username"
                    onChange={(event) => setImportName(event.target.value)}
                    list="legacy-usernames"
                  />
                  <datalist id="legacy-usernames">
                    {legacy.usernames.map((name) => (
                      <option key={name} value={name} />
                    ))}
                  </datalist>
                </label>
                <label>
                  该账号的密码
                  <input
                    type="password"
                    value={importPassword}
                    data-testid="import-password"
                    autoComplete="current-password"
                    onChange={(event) => setImportPassword(event.target.value)}
                  />
                </label>
                {importError && <p className="auth-error" role="alert">{importError}</p>}
                <button type="submit" className="primary auth-submit" disabled={busy} data-testid="import-submit">
                  导入并登录
                </button>
              </>
            )}
          </form>
        )}
      </div>
    </div>
  )
}
