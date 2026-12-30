# Scientific model audit — review branch, not recalibration

## 1. Numerical solver
The browser solver is an operator-split finite-volume approximation, not the unavailable Python BDF implementation and not the separate A7 analytical inversion model. Correct van Leer reconstruction for both flow directions; conservative explicit species updates; equal/opposite exchange; reject negative intermediate states rather than clipping inventories. Bed and dead-volume pressures solved in one tridiagonal system with two one-way valve active sets. Exact linear free-gas exchange update preserves inventory. Midpoint integration of piecewise linear inlet, stepping exactly to requested observations, flow-average endpoints and cloud snapshots. Two half steps accepted; one full step estimates local error. CH4 and N2 ledger independently checked (relative tolerance 1e-8). No claim of global accuracy from local control alone. Default max step 0.1 s, rtol 1e-3, atol 1e-10 (mixed state units, needs sensitivity testing).

## 2. Physical parameters
No changes to N2_PARAMS_A/B1, archived curves or original neural weights. At T=298.15 K, 511325 Pa, 253.32 mL free volume and 0.675 kg coal, the current shared-denominator adsorption formula gives ~2037.96 mL adsorbed CH4; ideal-gas free inventory ~1278.33 mL; total ~3316.29 mL, consistent with rounding of 3316.28 mL. A/B1 dead volumes 113.99/2.53 mL, diffusivity ratio 15.849/0.154, eta 1/0.58; differences do not establish identifiability. Require measured plumbing volume and inlet calibration, common inventory, independent diffusion measurements; then joint eight-case profile likelihood/Jacobian singular values. The original BDF uses additional gcf_ch4=1.05; browser equivalent not established. Its documented dual-site isotherm cannot be reconstructed from one shared denominator. Do not silently change either constitutive equation or fitted parameters.

## 3. Validation
npm run verify:model-audit (short regression tests); npm run verify:model-audit -- --full (48 runs, all 8 cases × A/B1 × 3 discretizations; report temporal/spatial differences). Use experimental time points, distinguish archive and live. Full original BDF validation requires missing core_bidisperse_v3.py, core_bidisperse_fv.py, core_bidisperse_v2.py and results_v3_all8.json. Do not assert reproduced metrics until execution. Absolute time and space convergence tolerances must be established with experimental uncertainty. Do not optimize against held-out cases.

## 4. Neural operators
physics_audit.py adds grid-aligned outlet integral consistency and full-time maximum residual, bounds and local readsorption diagnostics. Conservative recovery readout is a candidate only, not applied to current model. Existing 1D loss is soft outlet consistency, 2D is supervised surrogate with smoothness and local monotonic penalty, not full PDE residual. To enforce the original governing system, predict both gas species inventories/pressures, large-pore inventories and both species shell adsorption, fluxes and outlet inventory; enforce conservative discrete residuals and interface/boundary flux continuity, positivity and independent species balances. Do not force local CH4 desorption monotonicity under cyclic injection without proof. Need original BDF and full target states/checkpoints to train and evaluate. B1 already calibrated on constant+cp; distinguish no direct label training from independent held-out experimental validation. Report same time grid, hardware, end-to-end timings. No neural retraining in this change.

## 5. Evaluation
CRITIC signed correlation vs improved absolute correlation; constant columns excluded from conflict, ties share ranks, degenerate TOPSIS 0.5 (neutral convention). Monte Carlo ties split wins; live calculation multiplies economic factor. Archived win-rate display remains historical and must not be interpreted as recalculated. Fisher-Jenks does not split identical values; insufficient distinct values yield unclassified rather than old thresholds. Review changed outputs before publication.


## Verification scope

Short tests run using the solver's JavaScript body with TypeScript annotations stripped (not a TypeScript project build). Full 300 min and grid-convergence runs are not yet verified. Physical parameter calibration, original BDF and neural training remain blocked by missing dependencies/measurements; do not deploy as validated research results.

## Implicit adsorption update

Shared-denominator isotherm unchanged. Macro adsorption and five shell states use backward Euler, preserving both species. With D=1+sum K_j n_a,j, n_a,j=B_j D/(D+c_j); solve the monotone scalar equation 1=1/D+sum K_j B_j/(D+c_j) by bisection. No new parameters. Short tests only: nx=6, 60 s, B1 inlet interpolated from first 4 min archive samples.

```json
[
  {
    "id": "constant",
    "mb4": 1.4333135273127907e-15,
    "mb2": 1.2223718414608598e-14,
    "steps": 875,
    "rej": 7,
    "R": 0.009751936508739283,
    "ch4": 99.99999384343371,
    "ms": 521
  },
  {
    "id": "cp",
    "mb4": 1.2285544519823919e-15,
    "mb2": 2.275661110893702e-15,
    "steps": 1154,
    "rej": 8,
    "R": 0.10223315458566137,
    "ch4": 98.76773290888205,
    "ms": 626
  },
  {
    "id": "sin120",
    "mb4": 1.0237953766519933e-15,
    "mb2": 2.58572953895447e-15,
    "steps": 879,
    "rej": 7,
    "R": 0.010724784972889334,
    "ch4": 99.99998983600334,
    "ms": 502
  },
  {
    "id": "sin100",
    "mb4": 8.190363013215946e-16,
    "mb2": 3.3949939822419893e-15,
    "steps": 879,
    "rej": 7,
    "R": 0.010558074454251257,
    "ch4": 99.9999906325469,
    "ms": 474
  },
  {
    "id": "sin80",
    "mb4": 1.6380726026431892e-15,
    "mb2": 2.1792352922897153e-15,
    "steps": 878,
    "rej": 7,
    "R": 0.010399899675898546,
    "ch4": 99.99999133084204,
    "ms": 465
  },
  {
    "id": "ld120",
    "mb4": 8.190363013215946e-16,
    "mb2": 4.411212931974971e-15,
    "steps": 931,
    "rej": 7,
    "R": 0.019426264052811327,
    "ch4": 99.9997321358795,
    "ms": 480
  },
  {
    "id": "ld100",
    "mb4": 1.842831677973588e-15,
    "mb2": 1.6563108376610354e-15,
    "steps": 918,
    "rej": 7,
    "R": 0.016262112224216137,
    "ch4": 99.99990006986482,
    "ms": 495
  },
  {
    "id": "ld80",
    "mb4": 1.2285544519823919e-15,
    "mb2": 1.9663338184996724e-15,
    "steps": 901,
    "rej": 7,
    "R": 0.013003576325281261,
    "ch4": 99.99997082797445,
    "ms": 474
  }
]
```


## Full-horizon audit follow-up

See [full-horizon report](validation/FULL_HORIZON.md) and completed metrics. BPR grid dependence corrected at nx=24 reference; draft PR remains unmerged.


## Injection-history coupling follow-up

See [three-case history audit](validation/HISTORY_COUPLING.md), 33 completed diagnostic runs summarized in CSV. Baseline parameters unchanged. New findings: weak tested waveform sensitivity, opposite stage-dependent recovery bias, strong eta/rN2 response compensation. Independent flow/pressure and N2 inventory measurements still required. Draft PR remains unmerged.


## Necessary physical bounds follow-up

See [physical bounds and thermodynamic audit](validation/PHYSICAL_BOUNDS.md). B1 fixed micro diffusion imposes R(300 min)<=92.7053% irrespective of nonnegative surface history; two LD cases exceed this. No calibration or production source changes. Conditional flow constraints and thermodynamic reciprocity check; full coupled validation remains pending.


## Active research execution checklist

Use [RESEARCH_ROADMAP.md](RESEARCH_ROADMAP.md) as the single task and acceptance ledger. R00–R02 completed within stated scope; R03 next, blocked on independent kinetic and apparatus evidence. IAST analytic susceptibility passed 396 state checks; unequal diagonal Fick coefficients incompatible with reciprocal mobility in mixed states. No production parameters or solver changed.
