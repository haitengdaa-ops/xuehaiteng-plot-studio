import { economicFactor, improvedCriticWeights, lossScale, topsisScores } from './criticTopsis'
import { fisherJenks1d, gradeE } from './fisherJenks'
import type { PaperStage } from '../types'

export type StageEvaluation = {
  id: string
  label: string
  indicators: string[]
  modes: string[]
  weights: number[]
  closeness: number[]
  phi: number[]
  e: number[]
  gpr: number[]
}

export type EvaluationResult = {
  g0: number
  stages: StageEvaluation[]
  tProfitLow: number
  tProfitHigh: number
  tLoss: number
  profitGvf: number
  lossGvf: number
  profitN: number
  lossN: number
  grades: string[][]
  gradeCounts: Record<string, number>
  stageMeans: number[]
  stageMax: number[]
  t0Mean: number
}

const INDICATOR_ORDER = ['CCP', 'TSC', 'CNI', 'ICP', 'INP']

export function evaluatePaper(stages: PaperStage[]): EvaluationResult {
  const g0 = lossScale(stages.flatMap((stage) => stage.gpr))
  const evaluated = stages.map((stage) => {
    const weights = improvedCriticWeights(stage.values)
    const closeness = topsisScores(stage.values, weights)
    const phi = stage.gpr.map((value) => economicFactor(value, g0))
    return {
      id: stage.id,
      label: stage.label,
      indicators: stage.indicators,
      modes: stage.modes,
      weights,
      closeness,
      phi,
      e: closeness.map((value, index) => value * phi[index]),
      gpr: stage.gpr,
    }
  })

  const profit: number[] = []
  const loss: number[] = []
  evaluated.forEach((stage) => {
    stage.e.forEach((value, index) => {
      if (stage.gpr[index] > 0) profit.push(value)
      else loss.push(value)
    })
  })

  const profitBreaks = new Set(profit).size >= 3 ? fisherJenks1d(profit, 3) : null
  const lossBreaks = new Set(loss).size >= 2 ? fisherJenks1d(loss, 2) : null
  // No fabricated thresholds for an underdetermined grade partition.
  const tProfitLow = profitBreaks?.cutoffs[0] ?? NaN
  const tProfitHigh = profitBreaks?.cutoffs[1] ?? NaN
  const tLoss = lossBreaks?.cutoffs[0] ?? NaN

  const grades = evaluated.map((stage) =>
    stage.e.map((value, index) => (stage.gpr[index]>0 ? !profitBreaks : !lossBreaks) ? '未分级' : gradeE(value, stage.gpr[index], tProfitHigh, tProfitLow, tLoss)),
  )
  const gradeCounts: Record<string, number> = { 'Ⅰ级': 0, 'Ⅱ级': 0, 'Ⅲ级': 0, 'Ⅳ级': 0, 'Ⅴ级': 0 }
  grades.flat().forEach((grade) => {
    gradeCounts[grade] = (gradeCounts[grade] ?? 0) + 1
  })

  const conc = evaluated.filter((stage) => stage.id !== 'T0')
  return {
    g0,
    stages: evaluated,
    tProfitLow,
    tProfitHigh,
    tLoss,
    profitGvf: profitBreaks?.gvf ?? NaN,
    lossGvf: lossBreaks?.gvf ?? NaN,
    profitN: profit.length,
    lossN: loss.length,
    grades,
    gradeCounts,
    stageMeans: conc.map((stage) => stage.e.reduce((sum, value) => sum + value, 0) / stage.e.length),
    stageMax: conc.map((stage) => Math.max(...stage.e)),
    t0Mean: (() => {
      const t0 = evaluated.find((stage) => stage.id === 'T0')
      if (!t0 || t0.e.length === 0) return 0
      return t0.e.reduce((sum, value) => sum + value, 0) / t0.e.length
    })(),
  }
}

export function alignedWeights(stage: StageEvaluation): { name: string; value: number }[] {
  return INDICATOR_ORDER.map((name) => {
    const index = stage.indicators.indexOf(name)
    return { name, value: index >= 0 ? stage.weights[index] : 0 }
  })
}
