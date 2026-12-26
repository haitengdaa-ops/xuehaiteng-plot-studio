#!/usr/bin/env python3
"""
Stage 1 Spatiotemporal Dataset Generator for Granular-Coal Bidisperse N2-ECBM PI-MIONet.
Generates 184 strictly synthetic trajectories (160 train + 24 val) using core_bidisperse_v3.py (nx=40),
saving full 2D axial-time (x/L, t) fields:
  - y_ch4_field(t, x): fracture/inter-particle gas CH4 mole fraction (0..1)
  - qm_norm_field(t, x): micropore residual CH4 adsorbed fraction qm0_avg / Q40 (0..1)

ZERO DATA LEAKAGE: Real experimental sheets are NEVER loaded or referenced here.
"""
import json
import os
import sys
import time
from concurrent.futures import ProcessPoolExecutor, as_completed
import numpy as np

sys.path.insert(0, "/workspace/pnemo-n2ecbm-exp")
sys.path.insert(0, "/workspace/n2ecbm-neural-operator")

import core_bidisperse_v3 as v3
from core_bidisperse_fv import Q40
from generate_dataset import load_baseline_b1, sample_waveform, sample_params

OUT_DIR = "/workspace/n2ecbm-neural-operator"
OUT_NPZ = os.path.join(OUT_DIR, "dataset_st_pi_mionet.npz")

N_TRAIN = 160
N_VAL = 24
N_TOTAL = N_TRAIN + N_VAL
NX = 40
SEED = 20261227


def build_st_t_grid():
    # 101 points: dense in early breakthrough (0..1200s), medium (1300..4800s), smooth tail (5350..18000s)
    t1 = np.arange(0.0, 1200.0 + 1e-9, 30.0)         # 41 pts
    t2 = np.arange(1300.0, 4800.0 + 1e-9, 100.0)     # 36 pts
    t3 = np.linspace(5350.0, 18000.0, 24)            # 24 pts
    return np.concatenate([t1, t2, t3])              # 101 pts


def _worker(job):
    idx, seed_i, family, perturb, base, t_grid = job
    rng = np.random.default_rng(seed_i)
    t_full = np.arange(0.0, 18001.0, 1.0)
    q_full = sample_waveform(rng, t_full, family)
    p_dict = sample_params(rng, base, perturb)
    params = v3.BidisperseV3Params(
        k_a=p_dict["k_a"],
        d_m_eff=p_dict["d_m_eff"],
        beta=p_dict["beta"],
        alpha_L=p_dict["alpha_L"],
        f_a=p_dict["f_a"],
        f_dead=p_dict["f_dead"],
        r_n2=p_dict["r_n2"],
        eta_flow=p_dict["eta_flow"],
        gcf_ch4=p_dict["gcf_ch4"],
    )
    sol = v3.simulate_v3(t_full, q_full, params, nx=NX, t_eval=t_grid)

    cells = sol["cells"]  # (nt, nx, 16)
    nf0 = np.maximum(cells[:, :, 0], 0.0)
    nf1 = np.maximum(cells[:, :, 1], 0.0)
    y_ch4_field = np.clip(nf0 / np.maximum(nf0 + nf1, 1e-30), 0.0, 1.0)
    qm_norm_field = np.clip(sol["qm0_avg"] / Q40, 0.0, 1.0)

    v_full = np.r_[0.0, np.cumsum(0.5 * (q_full[:-1] + q_full[1:]) * (1.0 / 60.0))]
    q_grid = np.interp(t_grid, t_full, q_full)
    v_grid = np.interp(t_grid, t_full, v_full)

    mu = np.array([
        p_dict["k_a"],
        p_dict["d_m_eff"],
        p_dict["beta"],
        p_dict["alpha_L"],
        p_dict["f_a"],
        p_dict["r_n2"],
        p_dict["eta_flow"],
    ], dtype=np.float32)

    return {
        "idx": idx,
        "family": family,
        "perturb": perturb,
        "q_in": q_grid.astype(np.float32),
        "v_in": v_grid.astype(np.float32),
        "y_ch4_field": y_ch4_field.astype(np.float32),
        "qm_norm_field": qm_norm_field.astype(np.float32),
        "mu": mu,
        "mb_ch4": float(sol["ch4_mb_rel_err"]),
    }


def main():
    t0 = time.perf_counter()
    base = load_baseline_b1()
    t_grid = build_st_t_grid()
    x_grid = (np.arange(NX, dtype=np.float32) + 0.5) / float(NX)
    rng = np.random.default_rng(SEED)

    families = ["constant", "sinusoid", "square", "high_decay_ramp", "harmonic"]
    probs = [0.20, 0.25, 0.25, 0.15, 0.15]

    jobs = []
    for i in range(N_TOTAL):
        fam = str(rng.choice(families, p=probs))
        perturb = bool(rng.random() < 0.60)
        seed_i = int(rng.integers(1, 2**31 - 1))
        jobs.append((i, seed_i, fam, perturb, base, t_grid))

    n_workers = min(8, os.cpu_count() or 4)
    print(f"Generating {N_TOTAL} 2D spatiotemporal trajectories ({N_TRAIN} train + {N_VAL} val, grid {len(t_grid)}x{NX}) using {n_workers} workers...", flush=True)

    results = [None] * N_TOTAL
    done = 0
    with ProcessPoolExecutor(max_workers=n_workers) as ex:
        futs = [ex.submit(_worker, j) for j in jobs]
        for fut in as_completed(futs):
            r = fut.result()
            results[r["idx"]] = r
            done += 1
            if done % 30 == 0 or done == N_TOTAL:
                print(f"  Progress: {done}/{N_TOTAL} ({time.perf_counter() - t0:.1f}s elapsed)", flush=True)

    gen_time = time.perf_counter() - t0
    q_in = np.stack([r["q_in"] for r in results], axis=0)
    v_in = np.stack([r["v_in"] for r in results], axis=0)
    y_field = np.stack([r["y_ch4_field"] for r in results], axis=0)
    qm_field = np.stack([r["qm_norm_field"] for r in results], axis=0)
    mu = np.stack([r["mu"] for r in results], axis=0)
    mb_arr = np.array([r["mb_ch4"] for r in results], dtype=np.float64)
    fam_arr = np.array([r["family"] for r in results])
    pert_arr = np.array([r["perturb"] for r in results], dtype=bool)

    mu_base = np.array([
        base["k_a"], base["d_m_eff"], base["beta"], base["alpha_L"],
        base["f_a"], base["r_n2"], base["eta_flow"]
    ], dtype=np.float32)

    np.savez_compressed(
        OUT_NPZ,
        t_grid=t_grid.astype(np.float32),
        x_grid=x_grid,
        q_in=q_in,
        v_in=v_in,
        y_ch4_field=y_field,
        qm_norm_field=qm_field,
        mu=mu,
        mu_base=mu_base,
        family=fam_arr,
        perturbed=pert_arr,
        mb_ch4=mb_arr,
        n_train=np.int32(N_TRAIN),
        n_val=np.int32(N_VAL),
        gen_time_s=np.float64(gen_time),
    )
    print(f"Saved {OUT_NPZ} in {gen_time:.2f} s | shape y_ch4_field={y_field.shape} | max MB err={mb_arr.max():.2e}")


if __name__ == "__main__":
    main()
