import { solveN2Ecbm, type N2SolveInput, type N2SolveResult } from './n2ecbmSolver'

export type N2WorkerRequest = { id: number; input: N2SolveInput }
export type N2WorkerResponse = { id: number; result?: N2SolveResult; error?: string }

self.onmessage = (event: MessageEvent<N2WorkerRequest>) => {
  const { id, input } = event.data
  try {
    const result = solveN2Ecbm(input)
    const response: N2WorkerResponse = { id, result }
    self.postMessage(response)
  } catch (reason) {
    const response: N2WorkerResponse = { id, error: reason instanceof Error ? reason.message : '模拟失败' }
    self.postMessage(response)
  }
}
