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
  maxStep?: number
  rtol?: number
  atol?: number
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
  mbN2: number
  acceptedSteps: number
  rejectedSteps: number
  initialCh4Ml: number
  injectedN2Ml: number
  retainedN2Ml: number
  producedN2Ml: number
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

export function tvdFace(y: Float64Array, forward: boolean[]): number[] {
  const face = new Array<number>(y.length - 1)
  for (let i = 0; i < y.length - 1; i += 1) {
    if (forward[i]) {
      if (i === 0) face[i] = y[0]
      else {
        const denom = y[i + 1] - y[i]
        const r = Math.abs(denom) < 1e-14 ? 0 : (y[i] - y[i - 1]) / denom
        face[i] = y[i] + 0.5 * vanLeer(r) * denom
      }
    } else if (i === y.length - 2) face[i] = y[y.length - 1]
    else {
      const denom = y[i + 1] - y[i]
      const r = Math.abs(denom) < 1e-14 ? 0 : (y[i + 2] - y[i + 1]) / denom
      face[i] = y[i + 1] - 0.5 * vanLeer(r) * denom
    }
    // Bound only roundoff in the reconstruction, not species inventories.
    face[i] = Math.max(Math.min(y[i], y[i+1]), Math.min(Math.max(y[i], y[i+1]), face[i]))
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
  const n = actual.length
  let mean = 0
  for (let i = 0; i < n; i += 1) mean += actual[i]
  mean /= n || 1
  let ssTot = 0
  let ssRes = 0
  for (let i = 0; i < n; i += 1) {
    ssTot += (actual[i] - mean) ** 2
    ssRes += (actual[i] - predicted[i]) ** 2
  }
  return ssTot === 0 ? NaN : 1 - ssRes / ssTot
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
  const vDead = params.vDeadMl * 1e-6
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
  const dEff = new Array<number>(nx - 1)
  const cFace = new Array<number>(nx - 1)
  for (let i = 0; i < nx - 1; i += 1) {
    const pAvg = 0.5 * (pf[i] + pf[i + 1])
    const mu = mixViscosity(0.5 * (yf[i] + yf[i + 1]))
    cFace[i] = pAvg / rt
    conduct[i] = (AREA * cFace[i] * K_F) / (mu * dx)
    const vDarcy = (K_F / mu) * Math.abs(pf[i] - pf[i + 1]) / dx
    dEff[i] = binaryDiffusivity(pAvg) / TAU_G + params.alphaL * (vDarcy / layout.epsF)
  }

  const last = nx - 1
  const nd0 = Math.max(y[layout.dead], 0)
  const nd1 = Math.max(y[layout.dead + 1], 0)
  const pDead = Math.max(((nd0 + nd1) * rt) / layout.vDead, 1)
  const muOut = mixViscosity(yf[last])
  let conductOut = (AREA * ((0.5 * (pf[last] + pDead)) / rt) * K_F) / (muOut * 0.5 * dx)

  const inlet = interp(t + dt / 2, tSec, fIn)
  const lower = new Array<number>(nx).fill(0)
  const diag = new Array<number>(nx).fill(0)
  const upper = new Array<number>(nx).fill(0)
  const rhsN = new Array<number>(nx)
  const scale = rt / vf
  const pressureSolve = () => {
  for (let i = 0; i < nx; i += 1) {
    const gL = i === 0 ? 0 : conduct[i - 1]
    const gR = i === nx - 1 ? conductOut : conduct[i]
    lower[i] = i === 0 ? 0 : -dt * gL * scale
    upper[i] = i === nx - 1 ? 0 : -dt * gR * scale
    diag[i] = 1 + dt * (gL + gR) * scale
    const fin = i === 0 ? inlet : 0
    const deadTerm = i === nx - 1 ? dt * conductOut * pDead : 0
    rhsN[i] = nf[i] + dt * fin + deadTerm
  }
  return thomas(lower, diag, upper, rhsN)
  }
  let nfNew = pressureSolve()
  // Unidirectional outlet: solve the closed active set if the open solve reverses flow.
  if (nfNew[last] * scale <= pDead) { conductOut = 0; nfNew = pressureSolve() }

  const faceFlux = new Array<number>(nx - 1)
  for (let i = 0; i < nx - 1; i += 1) faceFlux[i] = conduct[i] * ((nfNew[i] - nfNew[i + 1]) * scale)
  const yFace = tvdFace(yf, faceFlux.map((value) => value >= 0))
  const outCore = Math.max(conductOut * (nfNew[last] * scale - pDead), 0)

  for (let i = 0; i < nx; i += 1) {
    const b = i * nvar
    const fTotL = i === 0 ? inlet : faceFlux[i - 1]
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
    // Equal and opposite dispersion flux; no renormalization or inventory clipping.
    y[b] = ch4
    y[b + 1] = n2

    if (y[b] < 0 || y[b+1] < 0) return false
    const pa0 = (y[b + 2] * rt) / va
    const pa1 = (Math.max(y[b + 3], 0) * rt) / va
    const pCell0 = (y[b] * rt) / vf
    const pCell1 = (y[b + 1] * rt) / vf
    const j0 = params.kA * (va / rt) * (pCell0 - pa0)
    const j1 = params.kA * (va / rt) * (pCell1 - pa1)
    y[b] -= dt * j0
    y[b + 1] -= dt * j1
    y[b + 2] += dt * j0
    y[b + 3] += dt * j1

    if (y[b] < 0 || y[b+1] < 0 || y[b+2] < 0 || y[b+3] < 0) return false
    const [qeq0, qeq1] = eqAdsorption((y[b + 2] * rt) / va, (y[b + 3] * rt) / va)
    const dqa0 = params.kA * (qeq0 - y[b + 4])
    const dqa1 = params.kA * (qeq1 - y[b + 5])
    y[b + 4] += dt * dqa0
    y[b + 5] += dt * dqa1
    y[b + 2] -= dt * (1 - params.beta) * layout.mi * dqa0
    y[b + 3] -= dt * (1 - params.beta) * layout.mi * dqa1

    if (y[b+2] < 0 || y[b+3] < 0 || y[b+4] < 0 || y[b+5] < 0) return false
    const dm2 = params.dMEff * params.rN2
    const stepShell = (offset: number, dm: number, qeq: number) => {
      const q = Array.from({ length: N_SHELLS }, (_, s) => y[b + offset + s])
      const jInt = G_INT.map((g, s) => dm * g * (q[s + 1] - q[s]))
      const jSurf = dm * G_SURF * (qeq - q[N_SHELLS - 1])
      const next = q.slice()
      next[0] += (dt * jInt[0]) / SHELL_W[0]
      for (let s = 1; s < N_SHELLS - 1; s += 1) next[s] += (dt * (jInt[s] - jInt[s - 1])) / SHELL_W[s]
      next[N_SHELLS - 1] += (dt * (jSurf - jInt[N_SHELLS - 2])) / SHELL_W[N_SHELLS - 1]
      for (let s = 0; s < N_SHELLS; s += 1) y[b + offset + s] = next[s]
      return jSurf
    }
    const jSurf0 = stepShell(6, params.dMEff, qeq0)
    const jSurf1 = stepShell(6 + N_SHELLS, dm2, qeq1)
    y[b + 2] -= dt * params.beta * layout.mi * jSurf0
    y[b + 3] -= dt * params.beta * layout.mi * jSurf1
  }

  y[layout.dead] = nd0 + dt * outCore * yf[last]
  y[layout.dead + 1] = nd1 + dt * outCore * (1 - yf[last])
  applyBpr(y, dt, layout)
  return y.every(value => Number.isFinite(value) && value >= 0)
}

function inventory(y: Float64Array, layout: Layout, beta: number, species: 0 | 1): number {
  let total = y[layout.dead + species]
  for (let i = 0; i < layout.nx; i += 1) {
    const b = i * layout.nvar
    let qm = 0
    for (let s = 0; s < N_SHELLS; s += 1) qm += SHELL_W[s] * y[b + 6 + species * N_SHELLS + s]
    total += y[b + species] + y[b + 2 + species] + (1 - beta) * layout.mi * y[b + 4 + species] + beta * layout.mi * qm
  }
  return total
}

export function validateN2Input(input: N2SolveInput): void {
  const n=input.tMin.length, q=input.params, nx=input.nx??24
  if(n<2||[input.qIn,input.ch4Exp,input.rExp].some(a=>a.length!==n||a.some(v=>!Number.isFinite(v)))) throw new Error('输入列长度必须一致，且全部为有限数值')
  if(input.tMin[0]!==0||input.tMin.some((t,i)=>!Number.isFinite(t)||(i>0&&t<=input.tMin[i-1]))) throw new Error('时间必须从 0 开始严格递增')
  if(input.qIn.some(x=>x<0)||input.ch4Exp.some(x=>x<0||x>100)||input.rExp.some(x=>x<0||x>1)) throw new Error('输入流量、浓度或恢复率超出物理范围')
  if(!Number.isInteger(nx)||nx<2||nx>200) throw new Error('空间网格数必须为 2–200 的整数')
  if(Object.values(q).some(x=>!Number.isFinite(x))||q.kA<0||q.dMEff<0||q.rN2<0||q.alphaL<0||q.beta<0||q.beta>1||q.fA<=0||q.fA>=1||q.vDeadMl<=0||q.fA*253.32+q.vDeadMl>=253.32||q.etaFlow<0||q.etaFlow>1) throw new Error('模型参数超出物理范围或体积分配无效')
  for(const [key,v] of Object.entries({maxStep:input.maxStep??0.1,rtol:input.rtol??1e-3,atol:input.atol??1e-10})) if(!Number.isFinite(v)||v<=0) throw new Error(key+' 必须为正有限值')
}

export function solveN2Ecbm(input: N2SolveInput): N2SolveResult {
  validateN2Input(input)
  const nx = input.nx ?? 24
  const layout = layoutOf(input.params, nx)
  const tSec = input.tMin.map(value=>value*60)
  const fIn = input.qIn.map(value=>value*input.params.etaFlow/(60*VM_ML))
  const y = initialState(layout)
  const ch4Init = inventory(y,layout,input.params.beta,0)
  const tEnd = tSec[tSec.length-1]
  const maxStep=input.maxStep??0.1,rtol=input.rtol??1e-3,atol=input.atol??1e-10
  let t=0,dt=Math.min(0.05,maxStep),injected=0,maxMb=0,maxMbN2=0,acceptedSteps=0,rejectedSteps=0
  const at = new Map<number, Float64Array>()
  const cloudTimes=[0,...Array.from({length:Math.floor(tEnd/60)},(_,i)=>(i+1)*60),tEnd]
  const checkpoints=[...new Set([...tSec,...cloudTimes,...tSec.flatMap(time=>[Math.max(0,time-30),Math.min(tEnd,time+30)])])].sort((a,b)=>a-b)
  at.set(0,y.slice())
  for(const stop of checkpoints.slice(1)){
    while(t<stop-1e-9){
      const h=Math.min(dt,stop-t)
      const full=y.slice(),half=y.slice()
      const ok=step(t,full,h,layout,input.params,tSec,fIn)
        && step(t,half,h/2,layout,input.params,tSec,fIn)
        && step(t+h/2,half,h/2,layout,input.params,tSec,fIn)
      // First-order split method: step doubling estimates local truncation error.
      let err=0
      if(ok) for(let i=0;i<y.length;i++) err=Math.max(err,Math.abs(full[i]-half[i])/(atol+rtol*Math.max(Math.abs(full[i]),Math.abs(half[i]),Math.abs(y[i]))))
      else err=Infinity
      const nextInjected=injected+h*interp(t+h/2,tSec,fIn)
      const mb=ok?Math.abs(inventory(half,layout,input.params.beta,0)+half[layout.cum]-ch4Init)/ch4Init:Infinity
      const mb2=ok?Math.abs(inventory(half,layout,input.params.beta,1)+half[layout.cum+1]-nextInjected)/Math.max(nextInjected,1e-12):Infinity
      if(err>1||mb>1e-8||mb2>1e-8){
        rejectedSteps++
        dt=h*Math.max(0.2,Math.min(0.5,0.8/Math.sqrt(err||1)))
        if(dt<1e-7)throw new Error('步长下限：非负性、双组分守恒或局部误差未满足')
        continue
      }
      y.set(half);t+=h;injected=nextInjected;acceptedSteps++
      maxMb=Math.max(maxMb,mb);maxMbN2=Math.max(maxMbN2,mb2)
      dt=Math.min(maxStep,h*Math.max(0.5,Math.min(2,0.9/Math.sqrt(Math.max(err,1e-8)))))
    }
    t=stop;at.set(stop,y.slice())
  }
  const snapshots=[...new Set(cloudTimes)].sort((a,b)=>a-b).map(t=>({t,y:at.get(t)!}))
  const ch4Pct=tSec.map(time=>{const state=at.get(time)!;return 100*state[layout.dead]/Math.max(state[layout.dead]+state[layout.dead+1],1e-30)})
  const rSim=tSec.map(time=>at.get(time)![layout.cum]*VM_ML/MINF_ML)
  // Preserve the existing centered 60 s average definition, not instantaneous outlet flux.
  const qMix=tSec.map(time=>{const a=Math.max(0,time-30),b=Math.min(tEnd,time+30),u=at.get(a)!,v=at.get(b)!
    return ((v[layout.cum]+v[layout.cum+1])-(u[layout.cum]+u[layout.cum+1]))*VM_ML*60/(b-a)})
  return { tMin:input.tMin,ch4Pct,rSim,qMix,r2Ch4:rSquared(input.ch4Exp,ch4Pct),r2R:rSquared(input.rExp,rSim),rmse:rmseOf(input.ch4Exp,ch4Pct),
    mbCh4:maxMb,mbN2:maxMbN2,acceptedSteps,rejectedSteps,initialCh4Ml:ch4Init*VM_ML,injectedN2Ml:injected*VM_ML,
    retainedN2Ml:inventory(y,layout,input.params.beta,1)*VM_ML,producedN2Ml:y[layout.cum+1]*VM_ML,
    contour:{tMin:snapshots.map(item=>item.t/60),xOverL:Array.from({length:nx},(_,i)=>(i+0.5)/nx),
      pfCh4Mpa:snapshots.map(item=>Array.from({length:nx},(_,i)=>item.y[i*layout.nvar]*layout.rt/layout.vf/1e6)),
      qmCh4:snapshots.map(item=>Array.from({length:nx},(_,i)=>{let qm=0;for(let s=0;s<N_SHELLS;s++)qm+=SHELL_W[s]*item.y[i*layout.nvar+6+s];return qm}))}
  }
}
