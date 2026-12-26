import raw from './n2ecbmV3.json'

export const N2_CASE_IDS = ['constant', 'cp', 'sin120', 'sin100', 'sin80', 'ld120', 'ld100', 'ld80'] as const
export type N2CaseId = (typeof N2_CASE_IDS)[number]
export type N2TrackId = 'B1' | 'A' | 'custom'

export type N2Params = {
  kA: number
  dMEff: number
  beta: number
  alphaL: number
  fA: number
  vDeadMl: number
  rN2: number
  etaFlow: number
}

export type N2CaseSeries = {
  tMin: number[]
  ch4Exp: number[]
  ch4A: number[]
  ch4B1: number[]
  rExp: number[]
  rA: number[]
  rB1: number[]
  qIn: number[]
  qMixExp: number[]
  qMixA: number[]
  qMixB1: number[]
}

export type N2Contour = {
  t_min: number[]
  x_over_L: number[]
  pf_ch4_mpa: number[][]
  qm_ch4: number[][]
}

type RawParams = {
  k_a_s_inv: number
  d_m_eff_s_inv: number
  beta: number
  alpha_L_m: number
  f_a: number
  V_dead_mL: number
  r_n2: number
  eta_flow: number
}

function toParams(rawParams: RawParams): N2Params {
  return {
    kA: rawParams.k_a_s_inv,
    dMEff: rawParams.d_m_eff_s_inv,
    beta: rawParams.beta,
    alphaL: rawParams.alpha_L_m,
    fA: rawParams.f_a,
    vDeadMl: rawParams.V_dead_mL,
    rN2: rawParams.r_n2,
    etaFlow: rawParams.eta_flow,
  }
}

const data = raw as {
  fixed: { VG_mL: number; MINF_mL: number }
  paramsA: RawParams
  paramsB1: RawParams
  metrics: Array<{
    case: N2CaseId
    trackA: { r2Ch4: number; r2R: number; rmse: number; mb: number }
    trackB1: { r2Ch4: number; r2R: number; rmse: number; mb: number }
  }>
  cases: Record<N2CaseId, N2CaseSeries>
  contoursA: Partial<Record<N2CaseId, N2Contour>>
  contoursB1: Partial<Record<N2CaseId, N2Contour>>
}

export const N2_FIXED = data.fixed
export const N2_PARAMS_A = toParams(data.paramsA)
export const N2_PARAMS_B1 = toParams(data.paramsB1)
export const N2_METRICS = data.metrics
export const N2_CASES = data.cases
export const N2_CONTOURS_A = data.contoursA
export const N2_CONTOURS_B1 = data.contoursB1

export const N2_B1_MEAN_R2 = N2_METRICS.reduce((sum, row) => sum + row.trackB1.r2Ch4, 0) / N2_METRICS.length
export const N2_B1_HIGH_COUNT = N2_METRICS.filter((row) => row.trackB1.r2Ch4 >= 0.99).length
export const N2_B1_MAX_MB = Math.max(...N2_METRICS.map((row) => row.trackB1.mb))

export function paramsForTrack(track: N2TrackId, custom?: N2Params): N2Params {
  if (track === 'A') return { ...N2_PARAMS_A }
  if (track === 'custom' && custom) return { ...custom }
  return { ...N2_PARAMS_B1 }
}
