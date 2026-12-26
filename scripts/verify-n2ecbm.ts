import { N2_CASES, N2_PARAMS_A, N2_PARAMS_B1 } from '../src/data/n2ecbmV3Data.ts'
import { solveN2Ecbm } from '../src/lib/n2ecbmSolver.ts'

function r2(actual: number[], predicted: number[]): number {
  const mean = actual.reduce((sum, value) => sum + value, 0) / actual.length
  let ssTot = 0
  let ssRes = 0
  for (let i = 0; i < actual.length; i += 1) {
    ssTot += (actual[i] - mean) ** 2
    ssRes += (actual[i] - predicted[i]) ** 2
  }
  return 1 - ssRes / ssTot
}

const sample = N2_CASES.constant
for (const [name, params, reference] of [
  ['Track A', N2_PARAMS_A, sample.ch4A],
  ['Track B1', N2_PARAMS_B1, sample.ch4B1],
] as const) {
  const started = Date.now()
  const result = solveN2Ecbm({
    tMin: sample.tMin,
    qIn: sample.qIn,
    ch4Exp: sample.ch4Exp,
    rExp: sample.rExp,
    params,
    nx: 24,
  })
  const match = r2(reference, result.ch4Pct)
  console.log(
    `${name} constant: ${Date.now() - started} ms | vs v3 R²=${match.toFixed(4)} | R²(CH4%)=${result.r2Ch4.toFixed(4)} | MB=${result.mbCh4.toExponential(2)}`,
  )
  if (result.mbCh4 > 1e-8) throw new Error(`${name} CH4 mass balance too large: ${result.mbCh4}`)
  if (match < 0.99) throw new Error(`${name} does not closely match verified v3 curve: R²=${match}`)
}

console.log('n2ecbm solver ok')
