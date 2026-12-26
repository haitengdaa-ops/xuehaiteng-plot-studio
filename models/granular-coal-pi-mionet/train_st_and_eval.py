#!/usr/bin/env python3
"""
Train Spatiotemporal PI-MIONet on strictly synthetic dataset_st_pi_mionet.npz (160 train + 24 val),
then run strict ZERO-SHOT 2D spatiotemporal evaluation on ALL 8 real experimental sheets (101 x 40 grid).
"""
import json
import os
import sys
import time
import numpy as np
import torch
import torch.nn.functional as F
from torch.utils.data import TensorDataset, DataLoader

sys.path.insert(0, "/workspace/pnemo-n2ecbm-exp")
sys.path.insert(0, "/workspace/n2ecbm-neural-operator")

import core_bidisperse_v3 as v3
import core_bidisperse_fv as fv
from core_bidisperse_fv import Q40
from st_pi_mionet import STPIMIONet

OUT_DIR = "/workspace/n2ecbm-neural-operator"
DATA_NPZ = os.path.join(OUT_DIR, "dataset_st_pi_mionet.npz")
CKPT_PATH = os.path.join(OUT_DIR, "st_pi_mionet_v1.pt")
RESULTS_JSON = os.path.join(OUT_DIR, "st_benchmark_results.json")
RESULTS_V3_JSON = "/workspace/pnemo-n2ecbm-exp/results_v3_all8.json"

EPOCHS = 280
BATCH_SIZE = 16
LR = 2.0e-3
WEIGHT_DECAY = 1e-4
SEED = 20261227


def r2_2d(y_true: np.ndarray, y_pred: np.ndarray) -> float:
    ss_res = float(np.sum((y_true - y_pred) ** 2))
    ss_tot = float(np.sum((y_true - np.mean(y_true)) ** 2))
    return 1.0 - ss_res / max(ss_tot, 1e-12)


def rmse_pp_2d(y_true: np.ndarray, y_pred: np.ndarray) -> float:
    return float(np.sqrt(np.mean((y_true - y_pred) ** 2)) * 100.0)


def train_model():
    torch.manual_seed(SEED)
    np.random.seed(SEED)
    torch.set_num_threads(min(8, os.cpu_count() or 4))

    data = np.load(DATA_NPZ)
    t_grid = torch.from_numpy(data["t_grid"]).float()          # (101,)
    x_grid = torch.from_numpy(data["x_grid"]).float()          # (40,)
    q_in = torch.from_numpy(data["q_in"]).float()              # (184, 101)
    v_in = torch.from_numpy(data["v_in"]).float()              # (184, 101)
    y_field = torch.from_numpy(data["y_ch4_field"]).float()    # (184, 101, 40)
    qm_field = torch.from_numpy(data["qm_norm_field"]).float() # (184, 101, 40)
    mu = torch.from_numpy(data["mu"]).float()                  # (184, 7)
    mu_base = torch.from_numpy(data["mu_base"]).float()
    n_train = int(data["n_train"])
    n_val = int(data["n_val"])
    gen_time_s = float(data["gen_time_s"])

    tr_ds = TensorDataset(q_in[:n_train], v_in[:n_train], mu[:n_train], y_field[:n_train], qm_field[:n_train])
    tr_loader = DataLoader(tr_ds, batch_size=BATCH_SIZE, shuffle=True, drop_last=False)

    va_q, va_v, va_mu = q_in[n_train:], v_in[n_train:], mu[n_train:]
    va_y, va_qm = y_field[n_train:], qm_field[n_train:]
    va_t = t_grid.unsqueeze(0).expand(va_q.shape[0], -1)

    model = STPIMIONet(mu_base=mu_base, latent_dim=128)
    n_params = sum(p.numel() for p in model.parameters())
    print(f"ST-PI-MIONet params: {n_params:,} | Train: {n_train}, Val: {n_val} | Epochs: {EPOCHS}", flush=True)

    opt = torch.optim.AdamW(model.parameters(), lr=LR, weight_decay=WEIGHT_DECAY)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=EPOCHS, eta_min=3e-5)

    w_t = torch.where(t_grid <= 3000.0, 2.0, 1.0).view(1, -1, 1)

    best_val = float("inf")
    best_state = None
    t0 = time.perf_counter()

    for ep in range(1, EPOCHS + 1):
        model.train()
        # Cycle through 4 interleaved spatial subsets (10 of 40 cells per epoch => full 40-cell coverage every 4 epochs)
        x_idx = torch.arange(ep % 4, len(x_grid), 4)
        x_sub = x_grid[x_idx]

        tr_loss_sum, n_seen = 0.0, 0
        for bq, bv, bmu, by, bqm in tr_loader:
            opt.zero_grad()
            bt = t_grid.unsqueeze(0).expand(bq.shape[0], -1)
            yp, qmp = model(bq, bv, bmu, bt, x_sub, bq, bv)
            by_sub = by[:, :, x_idx]
            bqm_sub = bqm[:, :, x_idx]

            l_y = torch.mean(w_t * (yp - by_sub) ** 2)
            l_qm = torch.mean(w_t * (qmp - bqm_sub) ** 2)
            # Mild physical smoothness + spatial monotonicity (gas CH4 generally increases along x/L)
            l_smooth = 1e-3 * (
                torch.mean((yp[:, 1:, :] - yp[:, :-1, :]) ** 2)
                + torch.mean((qmp[:, 1:, :] - qmp[:, :-1, :]) ** 2)
            )
            # Micropore desorption is monotone non-increasing in time at each x
            l_qm_mono = 0.5 * torch.mean(F.relu(qmp[:, 1:, :] - qmp[:, :-1, :]) ** 2)

            loss = 2.5 * l_y + 2.5 * l_qm + l_smooth + l_qm_mono
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 2.0)
            opt.step()
            tr_loss_sum += float(loss.item()) * bq.shape[0]
            n_seen += bq.shape[0]
        sched.step()

        if ep % 10 == 0 or ep == 1 or ep == EPOCHS:
            model.eval()
            with torch.no_grad():
                yp_v, qmp_v = model(va_q, va_v, va_mu, va_t, x_grid, va_q, va_v)
                vy_rmse = float(torch.sqrt(torch.mean((yp_v - va_y) ** 2)).item() * 100.0)
                vqm_rmse = float(torch.sqrt(torch.mean((qmp_v - va_qm) ** 2)).item() * 100.0)
                v_loss = float(torch.mean((yp_v - va_y) ** 2 + (qmp_v - va_qm) ** 2).item())

            if v_loss < best_val:
                best_val = v_loss
                best_state = {k: v.cpu().clone() for k, v in model.state_dict().items()}

            if ep % 40 == 0 or ep == 1 or ep == EPOCHS:
                el = time.perf_counter() - t0
                print(
                    f"Epoch {ep:3d}/{EPOCHS} ({el:5.1f}s) | tr={tr_loss_sum/n_seen:.5f} "
                    f"| val_y_RMSE={vy_rmse:.2f} pp | val_qm_RMSE={vqm_rmse:.2f} pp",
                    flush=True,
                )

    train_time_s = time.perf_counter() - t0
    model.load_state_dict(best_state)
    torch.save({
        "state_dict": best_state,
        "mu_base": mu_base,
        "t_grid": t_grid,
        "x_grid": x_grid,
        "latent_dim": 128,
        "n_params": n_params,
        "train_time_s": train_time_s,
        "best_val_mse": best_val,
    }, CKPT_PATH)
    print(f"Saved {CKPT_PATH} (best_val_mse={best_val:.6f}, train_time={train_time_s:.2f}s)", flush=True)
    return model, t_grid.numpy(), x_grid.numpy(), mu_base.numpy(), train_time_s, gen_time_s, n_train, n_val, n_params


def evaluate_zero_shot_2d(model, t_grid_np, x_grid_np, mu_base_np, train_time_s, gen_time_s, n_train, n_val, n_params):
    print("\n=== ZERO-SHOT 2D SPATIOTEMPORAL EVALUATION ON ALL 8 REAL EXPERIMENTAL SHEETS (101 x 40) ===", flush=True)
    model.eval()

    with open(RESULTS_V3_JSON, "r") as f:
        d_v3 = json.load(f)
    p = d_v3["params_v3_B1"]
    params_b1 = v3.BidisperseV3Params(
        k_a=float(p["k_a_s_inv"]), d_m_eff=float(p["d_m_eff_s_inv"]), beta=float(p["beta"]),
        alpha_L=float(p["alpha_L_m"]), f_a=float(p["f_a"]), f_dead=float(p["f_dead"]),
        r_n2=float(p["r_n2"]), eta_flow=float(p["eta_flow"]), gcf_ch4=float(p["gcf_ch4"]),
    )

    sheets = fv.load_all_sheets()
    mu_t = torch.from_numpy(mu_base_np).float().unsqueeze(0)
    t_grid_t = torch.from_numpy(t_grid_np).float().unsqueeze(0)
    x_grid_t = torch.from_numpy(x_grid_np).float()

    # Warmup
    with torch.no_grad():
        dq = torch.full((1, len(t_grid_np)), 60.0)
        dv = torch.linspace(0.0, 18000.0, len(t_grid_np)).unsqueeze(0)
        _ = model(dq, dv, mu_t, t_grid_t, x_grid_t, dq, dv)

    cases_out = {}
    bdf_times, op_times = [], []
    cloud_cases = {"constant", "cp", "sin120", "ld120"}

    for name in fv.SHEET_NAMES:
        s = sheets[name]
        t_exp = s["t"].astype(np.float64)
        t_rel = t_exp - t_exp[0]
        q_exp = s["q_in"].astype(np.float64)
        t_eval_abs = t_exp[0] + t_grid_np

        # 1. Run v3 BDF solver (nx=40)
        t0 = time.perf_counter()
        sol = v3.simulate_v3(t_exp, q_exp, params_b1, nx=40, t_eval=t_eval_abs)
        t_bdf = time.perf_counter() - t0
        bdf_times.append(t_bdf)

        cells = sol["cells"]
        nf0 = np.maximum(cells[:, :, 0], 0.0)
        nf1 = np.maximum(cells[:, :, 1], 0.0)
        y_bdf = np.clip(nf0 / np.maximum(nf0 + nf1, 1e-30), 0.0, 1.0)
        qm_bdf = np.clip(sol["qm0_avg"] / Q40, 0.0, 1.0)

        # 2. Zero-shot 2D ST-PI-MIONet inference on full 101x40 grid
        v_full = np.r_[0.0, np.cumsum(0.5 * (q_exp[:-1] + q_exp[1:]) * (1.0 / 60.0))]
        q_grid = np.interp(t_grid_np, t_rel, q_exp)
        v_grid = np.interp(t_grid_np, t_rel, v_full)
        q_gt = torch.from_numpy(q_grid).float().unsqueeze(0)
        v_gt = torch.from_numpy(v_grid).float().unsqueeze(0)

        t0 = time.perf_counter()
        with torch.no_grad():
            for _ in range(15):
                y_op_t, qm_op_t = model(q_gt, v_gt, mu_t, t_grid_t, x_grid_t, q_gt, v_gt)
        t_op = (time.perf_counter() - t0) / 15.0
        op_times.append(t_op)

        y_op = y_op_t[0].numpy()
        qm_op = qm_op_t[0].numpy()

        r2_y = r2_2d(y_bdf, y_op)
        rmse_y = rmse_pp_2d(y_bdf, y_op)
        r2_qm = r2_2d(qm_bdf, qm_op)
        rmse_qm = rmse_pp_2d(qm_bdf, qm_op)

        entry = {
            "y_ch4_field": {"r2": r2_y, "rmse_pp": rmse_y, "ic_max_err": float(np.max(np.abs(y_op[0, :] - 1.0)))},
            "qm_norm_field": {"r2": r2_qm, "rmse_pp": rmse_qm, "ic_max_err": float(np.max(np.abs(qm_op[0, :] - 1.0)))},
            "timing": {"bdf_s": t_bdf, "op_2d_ms": t_op * 1000.0},
        }
        if name in cloud_cases:
            entry["fields"] = {
                "y_bdf": np.round(y_bdf * 100.0, 3).tolist(),
                "y_op": np.round(y_op * 100.0, 3).tolist(),
                "qm_bdf": np.round(qm_bdf * 100.0, 3).tolist(),
                "qm_op": np.round(qm_op * 100.0, 3).tolist(),
            }
        cases_out[name] = entry
        print(
            f"{name:9s} | y_CH4(x,t): R2={r2_y:.5f} RMSE={rmse_y:.2f}pp | "
            f"qm(x,t): R2={r2_qm:.5f} RMSE={rmse_qm:.2f}pp | BDF={t_bdf:.2f}s Op2D={t_op*1000:.2f}ms",
            flush=True,
        )

    mean_bdf_s = float(np.mean(bdf_times))
    mean_op_ms = float(np.mean(op_times) * 1000.0)
    summary = {
        "n_train": n_train,
        "n_val": n_val,
        "grid_shape": [len(t_grid_np), len(x_grid_np)],
        "n_params": n_params,
        "dataset_gen_time_s": gen_time_s,
        "train_time_s": train_time_s,
        "epochs": EPOCHS,
        "mean_y_ch4_r2": float(np.mean([cases_out[k]["y_ch4_field"]["r2"] for k in fv.SHEET_NAMES])),
        "mean_y_ch4_rmse_pp": float(np.mean([cases_out[k]["y_ch4_field"]["rmse_pp"] for k in fv.SHEET_NAMES])),
        "mean_qm_norm_r2": float(np.mean([cases_out[k]["qm_norm_field"]["r2"] for k in fv.SHEET_NAMES])),
        "mean_qm_norm_rmse_pp": float(np.mean([cases_out[k]["qm_norm_field"]["rmse_pp"] for k in fv.SHEET_NAMES])),
        "timing": {
            "mean_bdf_s": mean_bdf_s,
            "mean_op_2d_ms": mean_op_ms,
            "speedup_2d_x": (mean_bdf_s * 1000.0) / mean_op_ms,
        },
    }

    print("\n=== 2D SPATIOTEMPORAL SUMMARY ===", flush=True)
    print(json.dumps(summary, indent=2, ensure_ascii=False), flush=True)

    with open(RESULTS_JSON, "w") as f:
        json.dump({
            "summary": summary,
            "t_grid_s": t_grid_np.tolist(),
            "x_grid": x_grid_np.tolist(),
            "cases": cases_out,
        }, f, indent=2, ensure_ascii=False, allow_nan=False)
    print(f"Saved strict JSON to {RESULTS_JSON}", flush=True)


if __name__ == "__main__":
    out = train_model()
    evaluate_zero_shot_2d(*out)
