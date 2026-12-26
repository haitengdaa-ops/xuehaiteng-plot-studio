#!/usr/bin/env python3
"""
Stage 1 Dataset Generator for Granular-Coal Bidisperse N2-ECBM PI-MIONet.
Generates strictly synthetic multi-waveform + multi-parameter trajectories using
the verified core_bidisperse_v3.py BDF solver (nx=40).

ZERO DATA LEAKAGE: Real experimental sheets are NEVER loaded or referenced here.
"""
import json
import os
import sys
import time
from concurrent.futures import ProcessPoolExecutor, as_completed
import numpy as np

sys.path.insert(0, "/workspace/pnemo-n2ecbm-exp")
import core_bidisperse_v3 as v3
from core_bidisperse_fv import MINF_ML

OUT_DIR = "/workspace/n2ecbm-neural-operator"
RESULTS_V3_JSON = "/workspace/pnemo-n2ecbm-exp/results_v3_all8.json"
OUT_NPZ = os.path.join(OUT_DIR, "dataset_pi_mionet.npz")

N_TRAIN = 180
N_VAL = 30
N_TOTAL = N_TRAIN + N_VAL
SEED = 20261226


def build_t_grid():
    t1 = np.arange(0.0, 1500.0 + 1e-9, 15.0)       # 101 pts (0..1500 every 15s)
    t2 = np.arange(1550.0, 6000.0 + 1e-9, 50.0)    # 90 pts  (1550..6000 every 50s)
    t3 = np.arange(6240.0, 18000.0 + 1e-9, 240.0)  # 50 pts  (6240..18000 every 240s)
    return np.concatenate([t1, t2, t3])            # 241 pts total


def load_baseline_b1():
    with open(RESULTS_V3_JSON, "r") as f:
        d = json.load(f)
    p = d["params_v3_B1"]
    return {
        "k_a": float(p["k_a_s_inv"]),
        "d_m_eff": float(p["d_m_eff_s_inv"]),
        "beta": float(p["beta"]),
        "alpha_L": float(p["alpha_L_m"]),
        "f_a": float(p["f_a"]),
        "f_dead": float(p["f_dead"]),
        "r_n2": float(p["r_n2"]),
        "eta_flow": float(p["eta_flow"]),
        "gcf_ch4": float(p["gcf_ch4"]),
    }


def sample_waveform(rng: np.random.Generator, t_full: np.ndarray, family: str) -> np.ndarray:
    """Generate a synthetic 1 Hz injection flow waveform q_in(t) in mL/min."""
    T = t_full[-1]
    if family == "constant":
        # Mix of log-uniform [25, 600] and focused mid/high values
        if rng.random() < 0.7:
            q0 = float(np.exp(rng.uniform(np.log(25.0), np.log(620.0))))
        else:
            q0 = float(rng.uniform(30.0, 580.0))
        q = np.full_like(t_full, q0)

    elif family == "sinusoid":
        mean_q = float(np.exp(rng.uniform(np.log(35.0), np.log(220.0))))
        rel_amp = float(rng.uniform(0.15, 1.0))
        amp = mean_q * rel_amp
        # Cover both short periods (40..300s) and long cycles (300..7200s)
        period = float(np.exp(rng.uniform(np.log(40.0), np.log(7200.0))))
        phase = float(rng.uniform(0.0, 2.0 * np.pi))
        q = mean_q + amp * np.sin(2.0 * np.pi * t_full / period + phase)
        q = np.clip(q, 0.0, 700.0)

    elif family == "square":
        mean_q = float(np.exp(rng.uniform(np.log(35.0), np.log(220.0))))
        rel_amp = float(rng.uniform(0.2, 1.0))
        low_q = max(0.0, mean_q * (1.0 - rel_amp))
        high_q = min(700.0, mean_q * (1.0 + rel_amp))
        period = float(np.exp(rng.uniform(np.log(40.0), np.log(7200.0))))
        duty = float(rng.uniform(0.25, 0.75))
        phase = float(rng.uniform(0.0, period))
        frac = ((t_full + phase) % period) / period
        # Smooth edges over ~2% of period (at least 2s) for physical MFC response
        edge = max(2.0 / period, 0.015)
        q = np.where(frac < duty, high_q, low_q)
        # Light smoothing with 3-pt moving average
        q = np.convolve(np.pad(q, 2, mode="edge"), np.ones(5) / 5.0, mode="valid")

    elif family == "high_decay_ramp":
        mode = rng.choice(["exp_decay", "piecewise"])
        if mode == "exp_decay":
            q_init = float(rng.uniform(250.0, 700.0))
            q_inf = float(rng.uniform(45.0, 560.0))
            tau = float(np.exp(rng.uniform(np.log(20.0), np.log(2500.0))))
            q = q_inf + (q_init - q_inf) * np.exp(-t_full / tau)
            # Optional mild drift/ripple
            if rng.random() < 0.4:
                ripple = rng.uniform(0.01, 0.04) * q_inf * np.sin(2.0 * np.pi * t_full / rng.uniform(200.0, 2000.0))
                q = np.clip(q + ripple, 10.0, 720.0)
        else:
            n_seg = int(rng.integers(2, 5))
            cuts = np.sort(rng.uniform(300.0, T - 300.0, size=n_seg - 1))
            levels = np.exp(rng.uniform(np.log(30.0), np.log(600.0), size=n_seg))
            q = np.full_like(t_full, levels[0])
            for c, lv in zip(cuts, levels[1:]):
                q = np.where(t_full >= c, lv, q)
            q = np.convolve(np.pad(q, 3, mode="edge"), np.ones(7) / 7.0, mode="valid")

    elif family == "harmonic":
        mean_q = float(np.exp(rng.uniform(np.log(40.0), np.log(300.0))))
        q = np.full_like(t_full, mean_q)
        n_comp = int(rng.integers(2, 4))
        for _ in range(n_comp):
            a = mean_q * float(rng.uniform(0.08, 0.45)) / n_comp
            per = float(np.exp(rng.uniform(np.log(50.0), np.log(6000.0))))
            ph = float(rng.uniform(0.0, 2.0 * np.pi))
            q = q + a * np.sin(2.0 * np.pi * t_full / per + ph)
        q = np.clip(q, 0.0, 700.0)
    else:
        raise ValueError(f"Unknown family: {family}")

    return q.astype(np.float64)


def sample_params(rng: np.random.Generator, base: dict, perturb: bool) -> dict:
    p = dict(base)
    if not perturb:
        return p
    # Smooth +/-30% log-perturbation on rates/lengths, bounded physical ranges on fractions
    def log_pert(val, rel=0.30):
        return float(val * np.exp(rng.uniform(-rel, rel)))

    p["k_a"] = log_pert(base["k_a"], 0.35)
    p["d_m_eff"] = log_pert(base["d_m_eff"], 0.35)
    p["beta"] = float(np.clip(base["beta"] + rng.uniform(-0.18, 0.18), 0.40, 0.88))
    p["alpha_L"] = log_pert(base["alpha_L"], 0.35)
    p["f_a"] = float(np.clip(log_pert(base["f_a"], 0.35), 0.015, 0.08))
    p["r_n2"] = log_pert(base["r_n2"], 0.35)
    p["eta_flow"] = float(np.clip(base["eta_flow"] * rng.uniform(0.75, 1.30), 0.42, 0.85))
    return p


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
    t0 = time.perf_counter()
    sol = v3.simulate_v3(t_full, q_full, params, nx=40, t_eval=t_grid)
    dt = time.perf_counter() - t0

    # Exact cumulative injected N2 volume V_in(t) in mL (raw q_in integrated over time)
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
    ], dtype=np.float64)

    return {
        "idx": idx,
        "family": family,
        "perturb": perturb,
        "q_in": q_grid.astype(np.float32),
        "v_in": v_grid.astype(np.float32),
        "y_ch4": (sol["ch4_pct"] / 100.0).astype(np.float32),
        "R": sol["R_sim"].astype(np.float32),
        "Q_mix": sol["Q_mix"].astype(np.float32),
        "mu": mu.astype(np.float32),
        "mb_ch4": float(sol["ch4_mb_rel_err"]),
        "dt": dt,
    }


def main():
    t_start = time.perf_counter()
    base = load_baseline_b1()
    t_grid = build_t_grid()
    rng = np.random.default_rng(SEED)

    families = ["constant", "sinusoid", "square", "high_decay_ramp", "harmonic"]
    probs = [0.20, 0.25, 0.25, 0.15, 0.15]

    jobs = []
    for i in range(N_TOTAL):
        fam = str(rng.choice(families, p=probs))
        # 40% baseline v3 Track B1 params, 60% perturbed params
        perturb = bool(rng.random() < 0.60)
        seed_i = int(rng.integers(1, 2**31 - 1))
        jobs.append((i, seed_i, fam, perturb, base, t_grid))

    n_workers = min(8, os.cpu_count() or 4)
    print(f"Generating {N_TOTAL} synthetic trajectories ({N_TRAIN} train + {N_VAL} val) using {n_workers} workers...", flush=True)

    results = [None] * N_TOTAL
    done = 0
    with ProcessPoolExecutor(max_workers=n_workers) as ex:
        futs = [ex.submit(_worker, j) for j in jobs]
        for fut in as_completed(futs):
            r = fut.result()
            results[r["idx"]] = r
            done += 1
            if done % 30 == 0 or done == N_TOTAL:
                elapsed = time.perf_counter() - t_start
                print(f"  Progress: {done}/{N_TOTAL} ({elapsed:.1f}s elapsed)", flush=True)

    total_time = time.perf_counter() - t_start
    q_in = np.stack([r["q_in"] for r in results], axis=0)
    v_in = np.stack([r["v_in"] for r in results], axis=0)
    y_ch4 = np.stack([r["y_ch4"] for r in results], axis=0)
    R = np.stack([r["R"] for r in results], axis=0)
    Q_mix = np.stack([r["Q_mix"] for r in results], axis=0)
    mu = np.stack([r["mu"] for r in results], axis=0)
    fam_arr = np.array([r["family"] for r in results])
    pert_arr = np.array([r["perturb"] for r in results], dtype=bool)
    mb_arr = np.array([r["mb_ch4"] for r in results], dtype=np.float64)

    mu_base = np.array([
        base["k_a"], base["d_m_eff"], base["beta"], base["alpha_L"],
        base["f_a"], base["r_n2"], base["eta_flow"]
    ], dtype=np.float32)

    np.savez_compressed(
        OUT_NPZ,
        t_grid=t_grid.astype(np.float32),
        q_in=q_in,
        v_in=v_in,
        y_ch4=y_ch4,
        R=R,
        Q_mix=Q_mix,
        mu=mu,
        mu_base=mu_base,
        family=fam_arr,
        perturbed=pert_arr,
        mb_ch4=mb_arr,
        n_train=np.int32(N_TRAIN),
        n_val=np.int32(N_VAL),
        gen_time_s=np.float64(total_time),
    )

    print(f"Saved {OUT_NPZ} in {total_time:.2f} s")
    print(f"  Max CH4 mass-balance rel err: {mb_arr.max():.2e}")
    print(f"  Family counts: { {f: int(np.sum(fam_arr == f)) for f in families} }")
    print(f"  Perturbed count: {int(pert_arr.sum())}/{N_TOTAL}")


if __name__ == "__main__":
    main()
