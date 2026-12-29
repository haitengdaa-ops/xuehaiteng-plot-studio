import { pearson, sampleStd } from './stats'

export function criticWeights(matrix: number[][], absoluteCorrelation = false): number[] {
  const rows = matrix.length
  const cols = matrix[0]?.length ?? 0
  if (rows === 0 || cols === 0) return []

  const columns = Array.from({ length: cols }, (_, col) => matrix.map((row) => row[col]))
  const sigma = columns.map((column) => sampleStd(column))
  const conflict = Array<number>(cols).fill(0)

  for (let j = 0; j < cols; j += 1) {
    let sum = 0
    for (let k = 0; k < cols; k += 1) {
      if (j === k || sigma[k] === 0) continue
      const r = Math.max(-1,Math.min(1,pearson(columns[j], columns[k])))
      sum += 1 - (absoluteCorrelation ? Math.abs(r) : r)
    }
    conflict[j] = sum
  }

  const info = sigma.map((value, index) => value * conflict[index])
  const total = info.reduce((sum, value) => sum + value, 0)
  if (total <= 1e-14) {
    const active=sigma.map(s=>s>0?1:0), n=active.reduce<number>((a,b)=>a+b,0)
    return n?active.map(v=>v/n):Array<number>(cols).fill(1/cols)
  }
  return info.map((value) => value / total)
}

export function improvedCriticWeights(matrix: number[][]): number[] { return criticWeights(matrix,true) }

export function topsisScores(matrix: number[][], weights: number[]): number[] {
  const rows = matrix.length
  const cols = matrix[0]?.length ?? 0
  const weighted = matrix.map((row) => row.map((value, col) => value * (weights[col] ?? 0)))
  const maxima = Array.from({ length: cols }, (_, col) =>
    Math.max(...weighted.map((row) => row[col])),
  )
  const minima = Array.from({ length: cols }, (_, col) =>
    Math.min(...weighted.map((row) => row[col])),
  )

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
    return denom === 0 ? 0.5 : dMinus / denom
  })
}

export function economicFactor(gpr: number, g0: number): number {
  if (gpr > 0) return 1
  if (g0 === 0) return gpr === 0 ? 1 : 0
  return Math.exp(gpr / g0)
}

export function lossScale(gprValues: number[]): number {
  const negatives = gprValues.filter((value) => value < 0).map((value) => Math.abs(value))
  if (negatives.length === 0) return 1
  return negatives.reduce((sum, value) => sum + value, 0) / negatives.length
}
