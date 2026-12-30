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
    // Freeze the original nx=24 reference outlet resistance during grid refinement.
    // This is a numerical reference, not an independently measured valve length.
    kBpr: (AREA * (K_F / 1.5e-5)) / (0.25 * (L_CORE / 24)),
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
  const conductOut = (AREA * ((0.5 * (pf[last] + pDead)) / rt) * K_F) / (muOut * 0.5 * dx)
  const conductBpr = layout.kBpr * (0.5 * (pDead + P0)) / rt
  const inlet = interp(t + dt / 2,tSec,fIn)
  // Coupled implicit pressure solve: bed + dead volume. Enumerate both check-valve states.
  // Coefficients frozen at the beginning of the substep; all face fluxes use the same solution.
  const pressureSolve = (openCore: boolean, openBpr: boolean) => {
    const n=nx+1
    const lower=new Array<number>(n).fill(0),diag=new Array<number>(n).fill(0),upper=new Array<number>(n).fill(0),rhs=new Array<number>(n).fill(0)
    for(let i=0;i<n;i++){
      const gl=i===0?0:i===nx?(openCore?conductOut:0):conduct[i-1]
      const gr=i===nx?(openBpr?conductBpr:0):i===last?(openCore?conductOut:0):conduct[i]
      lower[i]=-dt*gl
      upper[i]=i===nx?0:-dt*gr
      diag[i]=(i===nx?layout.vDead:vf)/rt+dt*(gl+gr)
      rhs[i]=(i===nx?nd0+nd1:nf[i])+(i===0?dt*inlet:0)+(i===nx?dt*gr*P0:0)
    }
    return thomas(lower,diag,upper,rhs)
  }
  let pressure: number[] = []
  let outCore=0,outBpr=0
  // Start with the previous active set, then try the remaining possibilities.
  const coreWasOpen=pf[last]>pDead,bprWasOpen=pDead>P0
  for(const [oc,ob] of [[coreWasOpen,bprWasOpen],[!coreWasOpen,bprWasOpen],[coreWasOpen,!bprWasOpen],[!coreWasOpen,!bprWasOpen]]){
    const trial=pressureSolve(oc,ob)
    const dc=trial[last]-trial[nx],db=trial[nx]-P0
    const tolerance=1e-7 // Pa; only to accommodate floating-point pressure equality.
    if((oc?dc>=-tolerance:dc<=tolerance)&&(ob?db>=-tolerance:db<=tolerance)){
      pressure=trial
      outCore=oc?Math.max(0,conductOut*dc):0
      outBpr=ob?Math.max(0,conductBpr*db):0
      break
    }
  }
  if(!pressure.length||pressure.some(v=>!Number.isFinite(v)||v<=0))return false
  const faceFlux=conduct.map((g,i)=>g*(pressure[i]-pressure[i+1]))
  const yFace=tvdFace(yf,faceFlux.map(v=>v>=0))
  const deadFraction=nd0/Math.max(nd0+nd1,1e-30)

  // Backward Euler shell diffusion: q_new = base + response * q_equilibrium.
  const shellOperator=(dm: number)=>{
    const lower=new Array<number>(N_SHELLS).fill(0),diag=new Array<number>(N_SHELLS).fill(1),upper=new Array<number>(N_SHELLS).fill(0),rhs=new Array<number>(N_SHELLS).fill(0)
    for(let k=0;k<N_SHELLS;k++){
      const left=k===0?0:dt*dm*G_INT[k-1]/SHELL_W[k]
      const right=dt*dm*(k===N_SHELLS-1?G_SURF:G_INT[k])/SHELL_W[k]
      lower[k]=-left;diag[k]+=left+right
      if(k<N_SHELLS-1)upper[k]=-right
      else rhs[k]=right
    }
    const solve=(q: number[])=>thomas(lower,diag.slice(),upper,q)
    return {solve,response:solve(rhs)}
  }
  const shell=[shellOperator(params.dMEff),shellOperator(params.dMEff*params.rN2)]
  const macroDecay=1/(1+dt*params.kA),macroMass=(1-params.beta)*layout.mi,microMass=params.beta*layout.mi
  const K=[rt/va/1e6/PL4,rt/va/1e6/PL2],QL=[QL4,QL2]
  const responseMass=shell.map(op=>macroMass*(1-macroDecay)+microMass*op.response.reduce((sum,x,k)=>sum+SHELL_W[k]*x,0))
  const c=responseMass.map((m,j)=>m*QL[j]*K[j])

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
    // Exact conservative exchange of the two free gas inventories for each species.
    const ratio=va/vf,relax=-Math.expm1(-params.kA*(1+ratio)*dt)/(1+ratio)
    const transfer0=(ratio*y[b]-y[b+2])*relax,transfer1=(ratio*y[b+1]-y[b+3])*relax
    y[b]-=transfer0; y[b+2]+=transfer0
    y[b+1]-=transfer1; y[b+3]+=transfer1

    if (y[b] < 0 || y[b+1] < 0 || y[b+2] < 0 || y[b+3] < 0) return false
    // Conservative implicit competitive adsorption. D solves
    // 1 = 1/D + sum_j K_j B_j/(D+c_j), D >= 1.
    const previous=[0,1].map(j=>Array.from({length:N_SHELLS},(_,k)=>y[b+6+j*N_SHELLS+k]))
    const base=previous.map((q,j)=>shell[j].solve(q))
    const B=[0,1].map(j=>y[b+2+j]+macroMass*(1-macroDecay)*y[b+4+j]+microMass*previous[j].reduce((sum,q,k)=>sum+SHELL_W[k]*(q-base[j][k]),0))
    if(B.some(v=>!Number.isFinite(v)||v<0))return false
    let lo=1,hi=1+K[0]*B[0]+K[1]*B[1]
    for(let iter=0;iter<52;iter++){
      const mid=(lo+hi)/2
      if(mid===lo||mid===hi)break
      const residual=1/mid+K[0]*B[0]/(mid+c[0])+K[1]*B[1]/(mid+c[1])-1
      if(residual>0)lo=mid
      else hi=mid
    }
    const D=(lo+hi)/2
    for(let j=0;j<2;j++){
      const gas=B[j]*D/(D+c[j]),qeq=QL[j]*K[j]*gas/D
      y[b+2+j]=gas
      y[b+4+j]=macroDecay*y[b+4+j]+(1-macroDecay)*qeq
      for(let k=0;k<N_SHELLS;k++)y[b+6+j*N_SHELLS+k]=base[j][k]+shell[j].response[k]*qeq
    }
  }

  y[layout.dead] = nd0 + dt * (outCore * yf[last]-outBpr*deadFraction)
  y[layout.dead + 1] = nd1 + dt * (outCore * (1-yf[last])-outBpr*(1-deadFraction))
  y[layout.cum] += dt*outBpr*deadFraction
  y[layout.cum+1] += dt*outBpr*(1-deadFraction)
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
