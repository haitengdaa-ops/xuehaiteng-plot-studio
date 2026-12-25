export function mean(values: number[]): number {
  if (values.length === 0) return 0
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

export function sampleStd(values: number[]): number {
  if (values.length < 2) return 0
  const mu = mean(values)
  const variance =
    values.reduce((sum, value) => sum + (value - mu) ** 2, 0) / (values.length - 1)
  return Math.sqrt(variance)
}

export function pearson(x: number[], y: number[]): number {
  const n = Math.min(x.length, y.length)
  if (n < 2) return 0
  const mx = mean(x.slice(0, n))
  const my = mean(y.slice(0, n))
  let num = 0
  let dx = 0
  let dy = 0
  for (let i = 0; i < n; i += 1) {
    const a = x[i] - mx
    const b = y[i] - my
    num += a * b
    dx += a * a
    dy += b * b
  }
  if (dx === 0 || dy === 0) return 0
  return num / Math.sqrt(dx * dy)
}

export function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0
  const pos = (sorted.length - 1) * q
  const base = Math.floor(pos)
  const rest = pos - base
  const next = sorted[base + 1]
  if (next === undefined) return sorted[base]
  return sorted[base] + rest * (next - sorted[base])
}

export function boxStats(values: number[]): {
  min: number
  q1: number
  median: number
  q3: number
  max: number
  mean: number
} {
  const sorted = [...values].sort((a, b) => a - b)
  return {
    min: sorted[0] ?? 0,
    q1: quantile(sorted, 0.25),
    median: quantile(sorted, 0.5),
    q3: quantile(sorted, 0.75),
    max: sorted[sorted.length - 1] ?? 0,
    mean: mean(values),
  }
}

export function gaussianKde(values: number[], grid: number[]): number[] {
  if (values.length === 0) return grid.map(() => 0)
  const sigma = sampleStd(values) || 1
  const bandwidth = 1.06 * sigma * values.length ** -0.2
  const norm = 1 / (values.length * bandwidth * Math.sqrt(2 * Math.PI))
  return grid.map((x) => {
    let density = 0
    for (const value of values) {
      const z = (x - value) / bandwidth
      density += Math.exp(-0.5 * z * z)
    }
    return density * norm
  })
}

export function linearRegression(x: number[], y: number[]): {
  slope: number
  intercept: number
  r2: number
} {
  const n = Math.min(x.length, y.length)
  if (n < 2) return { slope: 0, intercept: 0, r2: 0 }
  const mx = mean(x.slice(0, n))
  const my = mean(y.slice(0, n))
  let sxx = 0
  let sxy = 0
  let syy = 0
  for (let i = 0; i < n; i += 1) {
    const dx = x[i] - mx
    const dy = y[i] - my
    sxx += dx * dx
    sxy += dx * dy
    syy += dy * dy
  }
  const slope = sxx === 0 ? 0 : sxy / sxx
  const intercept = my - slope * mx
  const r2 = sxx === 0 || syy === 0 ? 0 : (sxy * sxy) / (sxx * syy)
  return { slope, intercept, r2 }
}

export function parseNumber(value: string): number | null {
  const trimmed = value.trim().replace(/,/g, '')
  if (!trimmed) return null
  const parsed = Number(trimmed)
  return Number.isFinite(parsed) ? parsed : null
}

export function columnNumbers(rows: string[][], index: number): number[] {
  return rows
    .map((row) => parseNumber(row[index] ?? ''))
    .filter((value): value is number => value !== null)
}
