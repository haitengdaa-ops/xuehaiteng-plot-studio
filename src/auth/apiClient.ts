export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(path, {
      credentials: 'same-origin',
      ...init,
      headers: {
        ...(init?.body ? { 'content-type': 'application/json' } : {}),
        ...init?.headers,
      },
    })
  } catch {
    throw new ApiError('无法连接账号服务', 0)
  }
  const text = await response.text()
  let payload: { error?: unknown } = {}
  if (text) {
    try {
      payload = JSON.parse(text) as { error?: unknown }
    } catch {
      throw new ApiError(response.ok ? '账号服务返回的不是有效数据' : apiFailure(response.status), response.status)
    }
  }
  if (!response.ok) {
    const message = typeof payload.error === 'string' && payload.error.trim() ? payload.error : apiFailure(response.status)
    throw new ApiError(message, response.status)
  }
  return payload as T
}

function apiFailure(status: number): string {
  if (status === 404) return '账号接口不存在（HTTP 404）'
  if (status === 503) return '账号服务暂时不可用（HTTP 503）'
  return `账号服务返回异常（HTTP ${status || '未知'}）`
}
