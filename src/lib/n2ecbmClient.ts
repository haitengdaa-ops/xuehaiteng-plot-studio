import { solveN2Ecbm, type N2SolveInput, type N2SolveResult } from './n2ecbmSolver'
import type { N2WorkerRequest, N2WorkerResponse } from './n2ecbmWorker'

let worker: Worker | null = null
let seq = 0

function getWorker(): Worker | null {
  if (typeof Worker === 'undefined') return null
  if (!worker) worker = new Worker(new URL('./n2ecbmWorker.ts', import.meta.url), { type: 'module' })
  return worker
}

export function runN2Solve(input: N2SolveInput): Promise<N2SolveResult> {
  const active = getWorker()
  if (!active) return Promise.resolve(solveN2Ecbm(input))
  const id = ++seq
  return new Promise((resolve, reject) => {
    const onMessage = (event: MessageEvent<N2WorkerResponse>) => {
      if (event.data.id !== id) return
      active.removeEventListener('message', onMessage)
      if (event.data.error || !event.data.result) reject(new Error(event.data.error || '模拟失败'))
      else resolve(event.data.result)
    }
    active.addEventListener('message', onMessage)
    const request: N2WorkerRequest = { id, input }
    active.postMessage(request)
  })
}
