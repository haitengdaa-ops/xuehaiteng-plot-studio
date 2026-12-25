import { PAPER_STAGES } from '../src/data/paper.ts'
import { evaluatePaper } from '../src/engine/evaluate.ts'

const result = evaluatePaper(PAPER_STAGES)
const expected = {
  g0: 1.2354166666666668,
  tProfitLow: 0.4271047956759404,
  tProfitHigh: 0.5740497502543261,
  tLoss: 0.34003379664399996,
}

function close(name: string, actual: number, target: number, tol = 1e-6) {
  const delta = Math.abs(actual - target)
  if (delta > tol) {
    throw new Error(`${name} mismatch: ${actual} vs ${target} (Δ=${delta})`)
  }
  console.log(`${name} = ${actual.toFixed(6)}`)
}

close('G0', result.g0, expected.g0, 1e-9)
close('t_profit_low', result.tProfitLow, expected.tProfitLow, 1e-8)
close('t_profit_high', result.tProfitHigh, expected.tProfitHigh, 1e-8)
close('t_loss', result.tLoss, expected.tLoss, 1e-8)

const s1 = result.stages.find((stage) => stage.id === 'S1')
if (!s1) throw new Error('missing S1')
const ld120 = s1.modes.indexOf('LD-120')
close('S1 LD-120 E', s1.e[ld120], 0.7124530638073988, 1e-8)

const s2 = result.stages.find((stage) => stage.id === 'S2')
if (!s2) throw new Error('missing S2')
const ccp = s2.indicators.indexOf('CCP')
close('S2 CCP weight', s2.weights[ccp], 0.133054, 5e-4)

console.log('GVF profit', result.profitGvf.toFixed(4), 'loss', result.lossGvf.toFixed(4))
console.log('grades', result.gradeCounts)
console.log('means', result.stageMeans.map((value) => value.toFixed(4)).join(', '))
console.log('engine ok')
