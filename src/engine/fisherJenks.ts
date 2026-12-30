export type FisherJenksResult = {
  clusters: number[][]
  cutoffs: number[]
  sdcm: number
  sdam: number
  gvf: number
}

export function fisherJenks1d(values: number[], k: number): FisherJenksResult {
  const x = [...values].sort((a, b) => a - b)
  const n = x.length
  if (values.some(v=>!Number.isFinite(v)) || !Number.isInteger(k) || k < 1 || k > n || k>new Set(x).size) {
    throw new Error(`Fisher-Jenks 分类数 k=${k} 超出样本数 n=${n}`)
  }

  const prefixSum = [0]
  const prefixSq = [0]
  for (const value of x) {
    prefixSum.push(prefixSum[prefixSum.length - 1] + value)
    prefixSq.push(prefixSq[prefixSq.length - 1] + value * value)
  }

  const intervalSse = (i: number, j: number): number => {
    const count = j - i + 1
    const sum = prefixSum[j + 1] - prefixSum[i]
    const sq = prefixSq[j + 1] - prefixSq[i]
    return Math.max(0, sq - (sum * sum) / count)
  }

  const dp = Array.from({ length: k }, () => Array<number>(n).fill(Number.POSITIVE_INFINITY))
  const back = Array.from({ length: k }, () => Array<number>(n).fill(0))

  for (let j = 0; j < n; j += 1) {
    dp[0][j] = intervalSse(0, j)
  }

  for (let c = 1; c < k; c += 1) {
    for (let j = c; j < n; j += 1) {
      for (let i = c; i <= j; i += 1) {
        if(x[i]===x[i-1])continue // equal values must not be split across grades
        const cost = dp[c - 1][i - 1] + intervalSse(i, j)
        if (cost < dp[c][j]) {
          dp[c][j] = cost
          back[c][j] = i
        }
      }
    }
  }

  const clusters: number[][] = []
  let end = n - 1
  for (let c = k - 1; c > 0; c -= 1) {
    const start = back[c][end]
    clusters.push(x.slice(start, end + 1))
    end = start - 1
  }
  clusters.push(x.slice(0, end + 1))
  clusters.reverse()

  const cutoffs = clusters.slice(0, -1).map((cluster, index) => {
    const next = clusters[index + 1]
    return 0.5 * (cluster[cluster.length - 1] + next[0])
  })

  const sdcm = dp[k - 1][n - 1]
  const sdam = intervalSse(0, n - 1)
  const gvf = sdam > 0 ? 1 - sdcm / sdam : 1

  return { clusters, cutoffs, sdcm, sdam, gvf }
}

export function gradeE(
  e: number,
  gpr: number,
  tProfitHigh: number,
  tProfitLow: number,
  tLoss: number,
): string {
  if (gpr > 0) {
    if (e >= tProfitHigh) return 'Ⅰ级'
    if (e >= tProfitLow) return 'Ⅱ级'
    return 'Ⅲ级'
  }
  if (e >= tLoss) return 'Ⅳ级'
  return 'Ⅴ级'
}
