import type { N2Params } from '../data/n2ecbmV3Data'

const R_GAS = 8.314462618
const T_K = 298.15
const P_ATM = 101325
const P0 = 511325
const VM_ML = 24465
const MC = 0.675
const L_CORE = 0.24
const D_CORE = 0.0652
const AREA = Math.PI * (D_CORE / 2) ** 2
const VBED = AREA * L_CORE
const VG = 253.32e-6
const MINF_ML = 3316.28
const QL4 = 0.92525
const QL2 = 0.63683
const PL4 = 3.3223
const PL2 = 1.81
const K_F = 1e-13
const TAU_G = 2
const N_SHELLS = 5

const SHELL_FACE = Array.from({ length: N_SHELLS + 1 }, (_, index) => (index / N_SHELLS) ** (1 / 3))
const SHELL_W = Array.from({ length: N_SHELLS }, (_, index) => SHELL_FACE[index + 1] ** 3 - SHELL_FACE[index] ** 3)
const SHELL_CENTER = Array.from({ length: N_SHELLS }, (_, index) => ((SHELL_FACE[index] ** 3 + SHELL_FACE[index + 1] ** 3) / 2) ** (1 / 3))
const G_INT = Array.from({ length: N_SHELLS - 1 }, (_, index) => (3 * SHELL_FACE[index + 1] ** 2) / (SHELL_CENTER[index + 1] - SHELL_CENTER[index]))
const G_SURF = 3 / (1 - SHELL_CENTER[N_SHELLS - 1])

export type N2SolveInput = {
  tMin: number[]
  qIn: number[]
  ch4Exp: number[]
  rExp: number[]
  params: N2Params
  nx?: number
}

export type N2SolveResult = {
  tMin: number[]
  ch4Pct: number[]
  rSim: number[]
  qMix: number[]
  r2Ch4: number
  r2R: number
  rmse: number
  mbCh4: number
  contour: {
    tMin: number[]
    xOverL: number[]
    pfCh4Mpa: number[][]
    qmCh4: number[][]
  }
}

function mixViscosity(y4: number): number {
  const y = Math.min(1, Math.max(0, y4))
  return y * 1.11e-5 + (1 - y) * 1.78e-5
}

function binaryDiffusivity(pressurePa: number): number {
  return 2.12e-5 * (P_ATM / Math.max(pressurePa, 1e4)) * (T_K / 298.15) ** 1.75
}

function eqAdsorption(pCh4Pa: number, pN2Pa: number): [number, number] {
  const p4 = Math.max(pCh4Pa, 0) / 1e6
  const p2 = Math.max(pN2Pa, 0) / 1e6
  const denom = 1 + p4 / PL4 + p2 / PL2
  return [(QL4 * p4) / PL4 / denom, (QL2 * p2) / PL2 / denom]
}

function vanLeer(r: number): number {
  return (r + Math.abs(r)) / (1 + Math.abs(r))
}

function tvdFace(y: Float64Array, forward: boolean[]): number[] {
  const face = new Array<number>(y.length - 1)
  for (let i = 0; i < y.length - 1; i += 1) {
    if (forward[i]) {
      if (i === 0) face[i] = y[0]
      else {
        const denom = y[i + 1] - y[i]
        const r = Math.abs(denom) < 1e-14 ? 0 : (y[i] - y[i - 1]) / denom
        face[i] = y[i] + 0.5 * vanLeer(r) * (y[i] - y[i - 1])
      }
    } else if (i === y.length - 2) face[i] = y[y.length - 1]
    else {
      const denom = y[i + 2] - y[i + 1]
      const r = Math.abs(denom) < 1e-14 ? 0 : (y[i + 1] - y[i]) / denom
      face[i] = y[i + 1] - 0.5 * vanLeer(r) * (y[i + 2] - y[i + 1])
    }
    face[i] = Math.min(1, Math.max(0, face[i]))
  }
  return face
}

function interp(t: number, ts: number[], values: number[]): number {
  if (t <= ts[0]) return values[0]
  if (t >= ts[ts.length - 1]) return values[values.length - 1]
  let lo = 0
  let hi = ts.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (ts[mid] <= t) lo = mid
    else hi = mid
  }
  const frac = (t - ts[lo]) / (ts[hi] - ts[lo] || 1)
  return values[lo] * (1 - frac) + values[hi] * frac
}

function rSquared(actual: number[], predicted: number[]): number {
  const n = Math.min(actual.length, predicted.length)
  let mean = 0
  for (let i = 0; i < n; i += 1) mean += actual[i]
  mean /= n || 1
  let ssTot = 0
  let ssRes = 0
  for (let i = 0; i < n; i += 1) {
    ssTot += (actual[i] - mean) ** 2
    ssRes += (actual[i] - predicted[i]) ** 2
  }
  return ssTot === 0 ? 1 : 1 - ssRes / ssTot
}

function rmseOf(actual: number[], predicted: number[]): number {
  const n = Math.min(actual.length, predicted.length)
  let sum = 0
  for (let i = 0; i < n; i += 1) sum += (actual[i] - predicted[i]) ** 2
  return Math.sqrt(sum / (n || 1))
}

type Layout = {
  nx: number
  nvar: number
  dead: number
  cum: number
  size: number
  dx: number
  vf: number
  va: number
  vDead: number
  epsF: number
  af: number
  mi: number
  rt: number
  kBpr: number
}

function layoutOf(params: N2Params, nx: number): Layout {
  const vDead = Math.max((params.vDeadMl / 253.32) * VG, 1e-12)
  const vaTot = params.fA * VG
  const vfTot = VG - vaTot - vDead
  if (vfTot <= 1e-10) throw new Error('体积分配无效：粒间空隙体积必须大于 0')
  const dx = L_CORE / nx
  const nvar = 6 + 2 * N_SHELLS
  return {
    nx,
    nvar,
    dead: nvar * nx,
    cum: nvar * nx + 2,
    size: nvar * nx + 4,
    dx,
    vf: vfTot / nx,
    va: vaTot / nx,
    vDead,
    epsF: vfTot / VBED,
    af: vfTot / L_CORE,
    mi: MC / nx,
    rt: R_GAS * T_K,
    kBpr: (AREA * (K_F / 1.5e-5)) / (0.25 * dx),
  }
}

function initialState(layout: Layout): Float64Array {
  const y = new Float64Array(layout.size)
  const nf0 = (P0 * layout.vf) / layout.rt
  const na0 = (P0 * layout.va) / layout.rt
  const [q4, q2] = eqAdsorption(P0, 0)
  for (let i = 0; i < layout.nx; i += 1) {
    const b = i * layout.nvar
    y[b] = nf0
    y[b + 2] = na0
    y[b + 4] = q4
    y[b + 5] = q2
    for (let s = 0; s < N_SHELLS; s += 1) {
      y[b + 6 + s] = q4
      y[b + 6 + N_SHELLS + s] = q2
    }
  }
  y[layout.dead] = (P0 * layout.vDead) / layout.rt
  return y
}

function thomas(lower: number[], diag: number[], upper: number[], rhs: number[]): number[] {
  const n = diag.length
  const c = upper.slice()
  const d = rhs.slice()
  for (let i = 1; i < n; i += 1) {
    const w = lower[i] / diag[i - 1]
    diag[i] -= w * c[i - 1]
    d[i] -= w * d[i - 1]
  }
  const x = new Array<number>(n)
  x[n - 1] = d[n - 1] / diag[n - 1]
  for (let i = n - 2; i >= 0; i -= 1) x[i] = (d[i] - c[i] * x[i + 1]) / diag[i]
  return x
}

function applyBpr(y: Float64Array, dt: number, layout: Layout): number {
  const nd0 = Math.max(y[layout.dead], 0)
  const nd1 = Math.max(y[layout.dead + 1], 0)
  const total = nd0 + nd1
  if (total <= 0) return 0
  const pressure = (total * layout.rt) / layout.vDead
  if (pressure <= P0) return 0
  const y4 = nd0 / total
  const cAvg = (0.5 * (pressure + P0)) / layout.rt
  const conductance = layout.kBpr * cAvg
  const nextTotal = (total + dt * conductance * P0) / (1 + (dt * conductance * layout.rt) / layout.vDead)
  const out = Math.max(total - nextTotal, 0)
  y[layout.dead] = nextTotal * y4
  y[layout.dead + 1] = nextTotal * (1 - y4)
  y[layout.cum] += out * y4
  y[layout.cum + 1] += out * (1 - y4)
  return out
}

function step(t: number, y: Float64Array, dt: number, layout: Layout, params: N2Params, tSec: number[], fIn: number[]) {
  const { nx, nvar, rt, vf, va, dx } = layout
  const yf = new Float64Array(nx)
  const nf = new Float64Array(nx)
  const pf = new Float64Array(nx)
  for (let i = 0; i < nx; i += 1) {
    const b = i * nvar
    const n0 = Math.max(y[b], 0)
    const n1 = Math.max(y[b + 1], 0)
    nf[i] = n0 + n1
    pf[i] = Math.max((nf[i] * rt) / vf, 1)
    yf[i] = n0 / Math.max(nf[i], 1e-30)
  }

  const conduct = new Array<number>(nx - 1)
  const forward = new Array<boolean>(nx - 1)
  const dEff = new Array<number>(nx - 1)
  const cFace = new Array<number>(nx - 1)
  for (let i = 0; i < nx - 1; i += 1) {
    const pAvg = 0.5 * (pf[i] + pf[i + 1])
    const mu = mixViscosity(0.5 * (yf[i] + yf[i + 1]))
    cFace[i] = pAvg / rt
    conduct[i] = (AREA * cFace[i] * K_F) / (mu * dx)
    forward[i] = pf[i] >= pf[i + 1]
    const vDarcy = (K_F / mu) * Math.abs(pf[i] - pf[i + 1]) / dx
    dEff[i] = binaryDiffusivity(pAvg) / TAU_G + params.alphaL * (vDarcy / layout.epsF)
  }

  const last = nx - 1
  const nd0 = Math.max(y[layout.dead], 0)
  const nd1 = Math.max(y[layout.dead + 1], 0)
  const pDead = Math.max(((nd0 + nd1) * rt) / layout.vDead, 1)
  const muOut = mixViscosity(yf[last])
  const conductOut = pf[last] > pDead ? (AREA * ((0.5 * (pf[last] + pDead)) / rt) * K_F) / (muOut * 0.5 * dx) : 0

  const lower = new Array<number>(nx).fill(0)
  const diag = new Array<number>(nx).fill(0)
  const upper = new Array<number>(nx).fill(0)
  const rhsN = new Array<number>(nx)
  const scale = rt / vf
  for (let i = 0; i < nx; i += 1) {
    const gL = i === 0 ? 0 : conduct[i - 1]
    const gR = i === nx - 1 ? conductOut : conduct[i]
    lower[i] = i === 0 ? 0 : -dt * gL * scale
    upper[i] = i === nx - 1 ? 0 : -dt * gR * scale
    diag[i] = 1 + dt * (gL + gR) * scale
    const fin = i === 0 ? interp(t, tSec, fIn) : 0
    const deadTerm = i === nx - 1 ? dt * conductOut * pDead : 0
    rhsN[i] = nf[i] + dt * fin + deadTerm
  }
  const nfNew = thomas(lower, diag, upper, rhsN)

  const faceFlux = new Array<number>(nx - 1)
  for (let i = 0; i < nx - 1; i += 1) faceFlux[i] = conduct[i] * ((nfNew[i] - nfNew[i + 1]) * scale)
  const yFace = tvdFace(yf, faceFlux.map((value) => value >= 0))
  const outCore = Math.max(conductOut * (nfNew[last] * scale - pDead), 0)

  for (let i = 0; i < nx; i += 1) {
    const b = i * nvar
    const fTotL = i === 0 ? interp(t, tSec, fIn) : faceFlux[i - 1]
    const fTotR = i === nx - 1 ? outCore : faceFlux[i]
    const yL = i === 0 ? 0 : yFace[i - 1]
    const yR = i === nx - 1 ? yf[last] : yFace[i]
    let ch4 = y[b] + dt * (fTotL * yL - fTotR * yR)
    let n2 = y[b + 1] + dt * (fTotL * (1 - yL) - fTotR * (1 - yR))
    if (i > 0) {
      const disp = dt * layout.af * dEff[i - 1] * cFace[i - 1] * (yf[i] - yf[i - 1]) / dx
      ch4 -= disp
      n2 += disp
    }
    if (i < nx - 1) {
      const disp = dt * layout.af * dEff[i] * cFace[i] * (yf[i + 1] - yf[i]) / dx
      ch4 += disp
      n2 -= disp
    }
    const total = Math.max(ch4 + n2, 1e-18)
    const target = Math.max(nfNew[i], 1e-18)
    y[b] = Math.max(ch4, 0) * (target / total)
    y[b + 1] = Math.max(n2, 0) * (target / total)

    const pa0 = (Math.max(y[b + 2], 0) * rt) / va
    const pa1 = (Math.max(y[b + 3], 0) * rt) / va
    const pCell0 = (y[b] * rt) / vf
    const pCell1 = (y[b + 1] * rt) / vf
    const j0 = params.kA * (va / rt) * (pCell0 - pa0)
    const j1 = params.kA * (va / rt) * (pCell1 - pa1)
    y[b] = Math.max(y[b] - dt * j0, 0)
    y[b + 1] = Math.max(y[b + 1] - dt * j1, 0)
    y[b + 2] = Math.max(y[b + 2] + dt * j0, 0)
    y[b + 3] = Math.max(y[b + 3] + dt * j1, 0)

    const [qeq0, qeq1] = eqAdsorption((y[b + 2] * rt) / va, (y[b + 3] * rt) / va)
    const dqa0 = params.kA * (qeq0 - y[b + 4])
    const dqa1 = params.kA * (qeq1 - y[b + 5])
    y[b + 4] = Math.max(y[b + 4] + dt * dqa0, 0)
    y[b + 5] = Math.max(y[b + 5] + dt * dqa1, 0)
    y[b + 2] = Math.max(y[b + 2] - dt * (1 - params.beta) * layout.mi * dqa0, 0)
    y[b + 3] = Math.max(y[b + 3] - dt * (1 - params.beta) * layout.mi * dqa1, 0)

    const dm2 = params.dMEff * params.rN2
    const stepShell = (offset: number, dm: number, qeq: number) => {
      const q = Array.from({ length: N_SHELLS }, (_, s) => y[b + offset + s])
      const jInt = G_INT.map((g, s) => dm * g * (q[s + 1] - q[s]))
      const jSurf = dm * G_SURF * (qeq - q[N_SHELLS - 1])
      const next = q.slice()
      next[0] += (dt * jInt[0]) / SHELL_W[0]
      for (let s = 1; s < N_SHELLS - 1; s += 1) next[s] += (dt * (jInt[s] - jInt[s - 1])) / SHELL_W[s]
      next[N_SHELLS - 1] += (dt * (jSurf - jInt[N_SHELLS - 2])) / SHELL_W[N_SHELLS - 1]
      for (let s = 0; s < N_SHELLS; s += 1) y[b + offset + s] = Math.max(next[s], 0)
      return jSurf
    }
    const jSurf0 = stepShell(6, params.dMEff, qeq0)
    const jSurf1 = stepShell(6 + N_SHELLS, dm2, qeq1)
    y[b + 2] = Math.max(y[b + 2] - dt * params.beta * layout.mi * jSurf0, 0)
    y[b + 3] = Math.max(y[b + 3] - dt * params.beta * layout.mi * jSurf1, 0)
  }

  y[layout.dead] = nd0 + dt * outCore * yf[last]
  y[layout.dead + 1] = nd1 + dt * outCore * (1 - yf[last])
  applyBpr(y, dt, layout)
}

function ch4Inventory(y: Float64Array, layout: Layout, beta: number): number {
  let total = y[layout.dead]
  for (let i = 0; i < layout.nx; i += 1) {
    const b = i * layout.nvar
    let qm = 0
    for (let s = 0; s < N_SHELLS; s += 1) qm += SHELL_W[s] * y[b + 6 + s]
    total += y[b] + y[b + 2] + (1 - beta) * layout.mi * y[b + 4] + beta * layout.mi * qm
  }
  return total
}

export function solveN2Ecbm(input: N2SolveInput): N2SolveResult {
  const nx = input.nx ?? 24
  const layout = layoutOf(input.params, nx)
  const tSec = input.tMin.map((value) => value * 60)
  const fIn = input.qIn.map((value) => Math.max(value * input.params.etaFlow, 0) / (60 * VM_ML))
  const y = initialState(layout)
  const ch4Init = ch4Inventory(y, layout, input.params.beta)
  const tEnd = tSec[tSec.length - 1]
  let t = tSec[0]
  let dt = 0.05
  let maxMb = 0
  const cumHist: { t: number; ch4: number; n2: number }[] = [{ t, ch4: 0, n2: 0 }]
  const snapshots: { t: number; y: Float64Array }[] = [{ t, y: y.slice() }]

  while (t < tEnd - 1e-9) {
    const h = Math.min(dt, tEnd - t)
    const before = y.slice()
    step(t, y, h, layout, input.params, tSec, fIn)
    const finite = y.every((value) => Number.isFinite(value))
    const mb = finite ? Math.abs(ch4Inventory(y, layout, input.params.beta) + y[layout.cum] - ch4Init) / ch4Init : Infinity
    if (!finite || mb > 1e-6) {
      y.set(before)
      dt *= 0.5
      if (dt < 1e-4) throw new Error('模拟未能稳定收敛')
      continue
    }
    t += h
    if (mb > maxMb) maxMb = mb
    cumHist.push({ t, ch4: y[layout.cum], n2: y[layout.cum + 1] })
    if (t - snapshots[snapshots.length - 1].t >= 60 || t >= tEnd - 1e-9) snapshots.push({ t, y: y.slice() })
    if (dt < 0.1) dt = Math.min(0.1, dt * 1.15)
  }

  const sampleCum = (time: number) => {
    if (time <= cumHist[0].t) return cumHist[0]
    for (let i = 1; i < cumHist.length; i += 1) {
      if (cumHist[i].t >= time) {
        const a = cumHist[i - 1]
        const b = cumHist[i]
        const f = (time - a.t) / (b.t - a.t || 1)
        return { t: time, ch4: a.ch4 + (b.ch4 - a.ch4) * f, n2: a.n2 + (b.n2 - a.n2) * f }
      }
    }
    return cumHist[cumHist.length - 1]
  }
  const stateAt = (time: number) => {
    if (time <= snapshots[0].t) return snapshots[0].y
    for (let i = 1; i < snapshots.length; i += 1) if (snapshots[i].t >= time) return snapshots[i].y
    return snapshots[snapshots.length - 1].y
  }

  const ch4Pct = tSec.map((time) => {
    const state = stateAt(time)
    const a = Math.max(state[layout.dead], 0)
    const b = Math.max(state[layout.dead + 1], 0)
    return (100 * a) / Math.max(a + b, 1e-30)
  })
  const rSim = tSec.map((time) => (sampleCum(time).ch4 * VM_ML) / MINF_ML)
  const qMix = tSec.map((time) => {
    const tA = Math.max(time - 30, tSec[0])
    const tB = Math.min(time + 30, tEnd)
    const a = sampleCum(tA)
    const b = sampleCum(tB)
    const dMol = b.ch4 + b.n2 - a.ch4 - a.n2
    return (dMol * VM_ML * 60) / Math.max(tB - tA, 1e-6)
  })

  return {
    tMin: input.tMin,
    ch4Pct,
    rSim,
    qMix,
    r2Ch4: rSquared(input.ch4Exp, ch4Pct),
    r2R: rSquared(input.rExp, rSim),
    rmse: rmseOf(input.ch4Exp, ch4Pct),
    mbCh4: maxMb,
    contour: {
      tMin: snapshots.map((item) => item.t / 60),
      xOverL: Array.from({ length: nx }, (_, index) => (index + 0.5) / nx),
      pfCh4Mpa: snapshots.map((item) => Array.from({ length: nx }, (_, index) => (Math.max(item.y[index * layout.nvar], 0) * layout.rt) / layout.vf / 1e6)),
      qmCh4: snapshots.map((item) =>
        Array.from({ length: nx }, (_, index) => {
          let qm = 0
          const b = index * layout.nvar
          for (let s = 0; s < N_SHELLS; s += 1) qm += SHELL_W[s] * item.y[b + 6 + s]
          return qm
        }),
      ),
    },
  }
}
