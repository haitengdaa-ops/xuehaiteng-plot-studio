import { useState } from 'react'
import { deleteAccount, listAccounts, projectCountFor } from '../auth/accounts'

type Props = {
  onClose: () => void
}

function formatTime(account: { builtIn?: boolean; createdAt: number }) {
  if (account.builtIn || !account.createdAt) return '内置账号'
  return new Date(account.createdAt).toLocaleString('zh-CN')
}

export function UserAdminModal({ onClose }: Props) {
  const [accounts, setAccounts] = useState(() => listAccounts())
  const [error, setError] = useState('')

  const refresh = () => setAccounts(listAccounts())

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card admin-modal" role="dialog" aria-label="用户管理" data-testid="user-admin-modal" onClick={(event) => event.stopPropagation()}>
        <div className="modal-head">
          <h2>用户管理</h2>
          <button type="button" onClick={onClose}>
            关闭
          </button>
        </div>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>账号</th>
                <th>角色</th>
                <th>注册时间</th>
                <th>项目数</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {accounts.map((account) => (
                <tr key={account.username} data-testid={`admin-row-${account.username}`}>
                  <td>{account.username}</td>
                  <td>
                    <span className={account.role === 'admin' ? 'role-badge admin' : 'role-badge'}>
                      {account.role === 'admin' ? '管理员' : '普通用户'}
                    </span>
                  </td>
                  <td>{formatTime(account)}</td>
                  <td>{projectCountFor(account.username)}</td>
                  <td>
                    {account.role === 'admin' ? (
                      <span className="admin-locked">不可删除</span>
                    ) : (
                      <button
                        type="button"
                        data-testid={`delete-user-${account.username}`}
                        onClick={() => {
                          try {
                            deleteAccount(account.username)
                            setError('')
                            refresh()
                          } catch (reason) {
                            setError(reason instanceof Error ? reason.message : '删除失败')
                          }
                        }}
                      >
                        删除
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {error && <p className="auth-error">{error}</p>}
      </div>
    </div>
  )
}
