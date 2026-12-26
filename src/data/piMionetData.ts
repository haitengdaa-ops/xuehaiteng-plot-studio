import raw from './piMionetBenchmark.json'
import type { N2CaseId } from './n2ecbmV3Data'

export type PiMetric = {
  r2_ch4: number
  r2_R: number
  ch4_rmse_pp: number
  R_rmse?: number
}

export type PiCase1d = {
  bdfVsExp: { r2_ch4: number; r2_R: number; ch4_rmse_pp: number }
  opVsBdf: PiMetric
  opVsExp: { r2_ch4: number; r2_R: number; ch4_rmse_pp: number }
  physics: {
    ic_y0: number
    ic_R0: number
    mb_outlet_rel_err: number
    max_mono_violation: number
    bdf_ch4_mb_rel_err: number
  }
  timing: { bdf_s: number; op_grid_ms: number; op_1hz_ms: number }
  plot: {
    tMin: number[]
    ch4Exp: Array<number | null>
    rExp: Array<number | null>
    ch4Bdf: Array<number | null>
    rBdf: Array<number | null>
    ch4Op: Array<number | null>
    rOp: Array<number | null>
  }
}

export type PiFieldMetric = { r2: number; rmse_pp: number; ic_max_err: number }

export type PiCase2d = {
  yCh4: PiFieldMetric
  qmNorm: PiFieldMetric
  timing: { bdf_s: number; op_2d_ms: number }
  fields: null | {
    yBdf: number[][]
    yOp: number[][]
    qmBdf: number[][]
    qmOp: number[][]
  }
}

type Raw = {
  summary1d: {
    n_train: number
    n_val: number
    n_params: number
    mean_bdf_vs_exp_r2_ch4: number
    mean_op_vs_bdf_r2_ch4: number
    mean_op_vs_bdf_r2_R: number
    mean_op_vs_bdf_rmse_pp: number
    mean_op_vs_exp_r2_ch4: number
    mean_op_vs_exp_r2_R: number
    mean_op_vs_exp_rmse_pp: number
    timing: {
      mean_bdf_s: number
      mean_op_grid_ms: number
      mean_op_1hz_ms: number
      batch100_grid_ms: number
      speedup_single_grid_x: number
      speedup_single_1hz_x: number
      speedup_batch100_grid_x: number
    }
  }
  summary2d: {
    n_train: number
    n_val: number
    grid_shape: [number, number]
    n_params: number
    mean_y_ch4_r2: number
    mean_y_ch4_rmse_pp: number
    mean_qm_norm_r2: number
    mean_qm_norm_rmse_pp: number
    timing: { mean_bdf_s: number; mean_op_2d_ms: number; speedup_2d_x: number }
  }
  cloudCases: N2CaseId[]
  displayGrid: {
    tMin: number[]
    xOverL: number[]
    sourceShape: [number, number]
    displayShape: [number, number]
  }
  cases1d: Record<N2CaseId, PiCase1d>
  cases2d: Record<N2CaseId, PiCase2d>
}

const data = raw as unknown as Raw

export const PI_SUMMARY_1D = data.summary1d
export const PI_SUMMARY_2D = data.summary2d
export const PI_CLOUD_CASES = data.cloudCases
export const PI_DISPLAY_GRID = data.displayGrid
export const PI_CASES_1D = data.cases1d
export const PI_CASES_2D = data.cases2d

export const PI_KPI = {
  r2Ch4VsBdf: 0.9951,
  r2Ch4VsExp: 0.991,
  r2YCh4: 0.9987,
  r2QmNorm: 0.9985,
  speedup1d: 347,
  speedup2d: 736,
  speedupBatch100: 21553,
  batchMsPerCase: 0.11,
  checkpointMb: 1.5,
} as const
