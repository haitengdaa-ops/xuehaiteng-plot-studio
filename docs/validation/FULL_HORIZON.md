# Full-horizon numerical audit (B1, 300 min)

Source baseline: a5b21abac4c808a6f7f7cf4b7a5ccf733de2f907. Existing B1 parameters unchanged. 76 archived observations (4 min interval); linearly interpolated inlet samples, NOT original 1 Hz inlet. All metrics recomputed on same sample grid. The corrected finite-volume equations were independently ported to C++ for runtime; same shell matrices, TVD flux, pressure active sets, conservative uptake and step doubling; safeguarded Newton finds the same unique scalar adsorption root instead of bisection, checkpoints every 30 s (including all observations). Verified CF/CP nx=6, t=60 s against prior TypeScript numerical values at displayed precision and step counts (875/1154). This is not execution of the entire TypeScript app or validation of the missing Python BDF. Experimental/inlet arrays copied from archived JSON, length and weighted numeric checksums checked. Values in CSV rounded for reporting.

- Completed 8 B1 runs, nx=24, 5 radial shells, maxStep=0.1 s, rtol=1e-3, atol=1e-10. Mean CH4 R2 0.9907106 vs archived 0.9946938; mean R R2 0.8495776 vs 0.8747801. Max relative balances CH4 1.012e-13 and N2 2.326e-12. Concentration R2 improved relative to archived curve only for LD120. No claim of improvement versus old browser code (not separately run). Sin120 endpoint R 0.883472 vs measured 0.7108; LD120 0.873375 vs 0.9477; model under-represents injection-mode effect.
- Grid convergence: CF and CP only. Fixed reference BPR conductance from nx=24: original valve length 0.25*L/24=0.0025 m, NOT measured. Original implementation coupled valve conductance to axial grid dx, invalidating same-boundary refinement. Updated code fixes it at reference, preserving nx=24. Axial grids 12/24/48, same dt limit/tolerance; time test at nx=24 with dt limit 0.05 s and tighter rtol 2.5e-4. Max observed concentration differences 24→48: CF 0.028067 pp; CP 0.015836 pp; time test CF 0.013065 pp, CP 0.024687 pp. Max recovery difference below 0.009 pp. These are small compared with experimental discrepancies; no formal grid-independent error bound. Radial shells fixed. Remaining 6 cases' complete refinements and all A runs not completed due runtime limit; incomplete outputs excluded. Full TypeScript test/build still pending.
- Preliminary flow consistency: integrate qMixExp*y and qMixExp*(1-y), trapezoid on 4-min samples; compare CH4 integral to final R*3316.28 mL. If inlet and outlet use same volume reference, aligned sampling and no additional nitrogen input, nonnegative final N2 inventory implies eta >= integral(Qout*(1-y))/integral(Qin). CF 0.585892, CP 0.623589, LD100 0.607831 exceed 0.58. CP output CH4 integral 2636.57 mL differs from recovery-derived 3007.20 mL by 370.63 mL (~12.3%). Coarse sampling and unknown flow-volume bases mean these are conditional diagnostic bounds, NOT independent calibration. Request original 1 Hz data, pressure/temperature/standard-volume calibration, physical dead-volume and regulator measurements. Do not adjust eta or diffusion to compensate. No parameter changes, no neural retraining.

## Remaining verification
- [x] B1 8 full-horizon runs (C++ port, archived input)
- [x] CF/CP full-horizon axial and temporal refinements
- [ ] Other six B1 full refinements and radial shell convergence
- [ ] A track full runs / refinements
- [ ] Reproduce original BDF on same input and compare old browser directly
- [ ] Full TypeScript build and execution
- [ ] Independent physical parameter identification / Jacobian and profile likelihood
- [ ] Full physical residuals and neural training
- [ ] Merge/deploy only after review

CSV files in docs/validation/ record completed evidence, not fabricated missing cases. For direct TS reproduction: npm run verify:model-audit -- --full --case=cp --track=B1. Omit selectors to run all cases/tracks (64 runs). The full script is prepared but not executed in this environment.
