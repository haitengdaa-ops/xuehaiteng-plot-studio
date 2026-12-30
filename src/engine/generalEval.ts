import { criticWeights, improvedCriticWeights } from './criticTopsis'

export type IndicatorDirection = 1 | -1
export type GeneralAlgorithm = 'e-critic' | 'entropy' | 'critic'

export type WeightRow = {
  name: string
  entropy: number
  critic: number
  combined: number
}

export type RankRow = {
  name: string
  dPlus: number
  dMinus: number
  score: number
  rank: number
}

export type GeneralEvalResult = {
  weights: WeightRow[]
  ranks: RankRow[]
}

function column(matrix: number[][], index: number): number[] {
  return matrix.map((row) => row[index] ?? 0)
}

export function entropyWeights(matrix: number[][]): number[] {
  const rows = matrix.length
  const cols = matrix[0]?.length ?? 0
  if (rows === 0 || cols === 0) return []
  const k = rows > 1 ? 1 / Math.log(rows) : 1
  const diversity = Array.from({ length: cols }, (_, col) => {
    const values = column(matrix, col).map((value) => Math.max(value, 0))
    const total = values.reduce((sum, value) => sum + value, 0)
    if (total === 0) return 0
    const entropy = values.reduce((sum, value) => {
      if (value <= 0) return sum
      const p = value / total
      return sum + p * Math.log(p)
    }, 0)
    return Math.max(0, 1 + k * entropy)
  })
  const sum = diversity.reduce((acc, value) => acc + value, 0)
  if (sum <= 1e-14) return Array<number>(cols).fill(1 / cols)
  return diversity.map((value) => value / sum)
}

export function combineWeights(entropy: number[], critic: number[]): number[] {
  const raw = entropy.map((value, index) => value * (critic[index] ?? 0))
  const sum = raw.reduce((acc, value) => acc + value, 0)
  if (sum === 0) return entropy.map(() => 1 / Math.max(entropy.length, 1))
  return raw.map((value) => value / sum)
}

export function benefitMatrix(matrix: number[][], directions: IndicatorDirection[]): number[][] {
  const cols = matrix[0]?.length ?? 0
  const bounds = Array.from({ length: cols }, (_, col) => {
    const values = column(matrix, col)
    return { min: Math.min(...values), max: Math.max(...values) }
  })
  return matrix.map((row) =>
    row.map((value, col) => {
      const { min, max } = bounds[col]
      if (max === min) return 1
      const unit = (value - min) / (max - min)
      return directions[col] === -1 ? 1 - unit : unit
    }),
  )
}

export function topsisDetail(matrix: number[][], weights: number[]): { dPlus: number; dMinus: number; closeness: number }[] {
  const rows = matrix.length
  const cols = matrix[0]?.length ?? 0
  const weighted = matrix.map((row) => row.map((value, col) => value * (weights[col] ?? 0)))
  const maxima = Array.from({ length: cols }, (_, col) => Math.max(...weighted.map((row) => row[col])))
  const minima = Array.from({ length: cols }, (_, col) => Math.min(...weighted.map((row) => row[col])))
  return Array.from({ length: rows }, (_, row) => {
    let plus = 0
    let minus = 0
    for (let col = 0; col < cols; col += 1) {
      plus += (weighted[row][col] - maxima[col]) ** 2
      minus += (weighted[row][col] - minima[col]) ** 2
    }
    const dPlus = Math.sqrt(plus)
    const dMinus = Math.sqrt(minus)
    const denom = dPlus + dMinus
    return { dPlus, dMinus, closeness: denom === 0 ? 0.5 : dMinus / denom }
  })
}

export function stageWeightRows(indicators: string[], matrix: number[][], engineWeights: number[]): WeightRow[] {
  const entropy = entropyWeights(matrix)
  const critic = improvedCriticWeights(matrix)
  return indicators.map((name, index) => ({
    name,
    entropy: entropy[index] ?? 0,
    critic: critic[index] ?? 0,
    combined: engineWeights[index] ?? 0,
  }))
}

export function evaluateGeneral(
  names: string[],
  indicators: string[],
  matrix: number[][],
  directions: IndicatorDirection[],
  algorithm: GeneralAlgorithm,
): GeneralEvalResult {
  if (!matrix.length || !indicators.length || names.length!==matrix.length || directions.length!==indicators.length || matrix.some(row=>row.length!==indicators.length||row.some(v=>!Number.isFinite(v)))) throw new Error('评价矩阵必须完整、有限且列数一致')
  const oriented = benefitMatrix(matrix, directions)
  const entropy = entropyWeights(oriented)
  const critic = improvedCriticWeights(oriented)
  const combined = combineWeights(entropy, critic)
  const used = algorithm === 'entropy' ? entropy : algorithm === 'critic' ? criticWeights(oriented) : combined
  const detail = topsisDetail(oriented, used)
  const order = detail
    .map((item, index) => ({ index, score: item.closeness }))
    .sort((left, right) => right.score - left.score)
  const rankOf = new Map<number,number>()
  let rank=1
  order.forEach((item,i)=>{if(i>0&&Math.abs(item.score-order[i-1].score)>1e-12)rank=i+1;rankOf.set(item.index,rank)})
  return {
    weights: indicators.map((name, index) => ({
      name,
      entropy: entropy[index] ?? 0,
      critic: critic[index] ?? 0,
      combined: used[index] ?? 0,
    })),
    ranks: names.map((name, index) => ({
      name,
      dPlus: detail[index]?.dPlus ?? 0,
      dMinus: detail[index]?.dMinus ?? 0,
      score: detail[index]?.closeness ?? 0,
      rank: rankOf.get(index) ?? index + 1,
    })),
  }
}

export const GENERAL_SAMPLE = {
  indicators: ['成本', '效率', '稳定性'],
  directions: [-1, 1, 1] as IndicatorDirection[],
  rows: [
    { name: '方案A', values: [12, 80, 0.91] },
    { name: '方案B', values: [9, 72, 0.84] },
    { name: '方案C', values: [15, 88, 0.76] },
    { name: '方案D', values: [11, 79, 0.88] },
  ],
}
