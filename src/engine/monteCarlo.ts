function mulberry32(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state += 0x6d2b79f5
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function dirichletOnes(random: () => number, k: number): number[] {
  const draws = Array.from({ length: k }, () => -Math.log(Math.max(random(), 1e-12)))
  const total = draws.reduce((sum, value) => sum + value, 0)
  return draws.map((value) => value / total)
}

export function monteCarloWinrate(
  matrix: number[][],
  samples = 20000,
  seed = 42,
): number[] {
  const rows = matrix.length
  const cols = matrix[0]?.length ?? 0
  if (rows === 0 || cols === 0) return []

  const maxima = Array.from({ length: cols }, (_, col) =>
    Math.max(...matrix.map((row) => row[col])),
  )
  const minima = Array.from({ length: cols }, (_, col) =>
    Math.min(...matrix.map((row) => row[col])),
  )
  const plusGap = matrix.map((row) => row.map((value, col) => (maxima[col] - value) ** 2))
  const minusGap = matrix.map((row) => row.map((value, col) => (value - minima[col]) ** 2))

  const random = mulberry32(seed)
  const wins = Array<number>(rows).fill(0)
  const restIndex = Array.from({ length: cols }, (_, index) => index).filter((index) => index !== 0)

  for (let sample = 0; sample < samples; sample += 1) {
    const wCcp = 0.25 + random() * 0.3
    const rest = dirichletOnes(random, Math.max(cols - 1, 1))
    const weights = Array<number>(cols).fill(0)
    weights[0] = cols === 1 ? 1 : wCcp
    restIndex.forEach((col, index) => {
      weights[col] = rest[index] * (1 - wCcp)
    })
    const w2 = weights.map((weight) => weight * weight)

    let best = -1
    let bestScore = -Infinity
    for (let row = 0; row < rows; row += 1) {
      let plus = 0
      let minus = 0
      for (let col = 0; col < cols; col += 1) {
        plus += plusGap[row][col] * w2[col]
        minus += minusGap[row][col] * w2[col]
      }
      const denom = Math.sqrt(plus) + Math.sqrt(minus)
      const score = denom === 0 ? 0 : Math.sqrt(minus) / denom
      if (score > bestScore) {
        bestScore = score
        best = row
      }
    }
    if (best >= 0) wins[best] += 1
  }

  return wins.map((count) => (count / samples) * 100)
}
