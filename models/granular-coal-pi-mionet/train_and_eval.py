#!/usr/bin/env python3
"""
Train PI-MIONet on strictly synthetic dataset_pi_mionet.npz (180 train + 30 val),
then run strict ZERO-SHOT benchmark on ALL 8 real experimental sheets at 1 Hz (18,001 pts).
"""
import json
import os
import sys
import time
import numpy as np
import torch
from torch.utils.data import TensorDataset, DataLoader

sys.path.insert(0, "/workspace/pnemo-n2ecbm-exp")
sys.path.insert(0, "/workspace/n2ecbm-neural-operator")

import core_bidisperse_v3 as v3
import core_bidisperse_fv as fv
from pi_mionet import PIMIONet, compute_physics_loss, MINF_ML

OUT_DIR = "/workspace/n2ecbm-neural-operator"
DATA_NPZ = os.path.join(OUT_DIR, "dataset_pi_mionet.npz")
CKPT_PATH = os.path.join(OUT_DIR, "pi_mionet_v1.pt")
RESULTS_JSON = os.path.join(OUT_DIR, "benchmark_results.json")
RESULTS_V3_JSON = "/workspace/pnemo-n2ecbm-exp/results_v3_all8.json"

EPOCHS = 650
BATCH_SIZE = 16
LR = 1.8e-3
WEIGHT_DECAY = 1e-4
SEED = 20261226


def r2_score(y_true: np.ndarray, y_pred: np.ndarray) -> float:
    m = np.isfinite(y_true) & np.isfinite(y_pred)
    yt, yp = y_true[m], y_pred[m]
    ss_res = float(np.sum((yt - yp) ** 2))
    ss_tot = float(np.sum((yt - np.mean(yt)) ** 2))
    return 1.0 - ss_res / max(ss_tot, 1e-12)


def rmse(y_true: np.ndarray, y_pred: np.ndarray) -> float:
    m = np.isfinite(y_true) & np.isfinite(y_pred)
    return float(np.sqrt(np.mean((y_true[m] - y_pred[m]) ** 2)))


def train_model():
    torch.manual_seed(SEED)
    np.random.seed(SEED)
    torch.set_num_threads(min(8, os.cpu_count() or 4))

    data = np.load(DATA_NPZ)
    t_grid = torch.from_numpy(data["t_grid"]).float()
    q_in = torch.from_numpy(data["q_in"]).float()
    v_in = torch.from_numpy(data["v_in"]).float()
    y_ch4 = torch.from_numpy(data["y_ch4"]).float()
    R = torch.from_numpy(data["R"]).float()
    Q_mix = torch.from_numpy(data["Q_mix"]).float()
    mu = torch.from_numpy(data["mu"]).float()
    mu_base = torch.from_numpy(data["mu_base"]).float()
    n_train = int(data["n_train"])
    n_val = int(data["n_val"])
    gen_time_s = float(data["gen_time_s"])

    assert not torch.isnan(y_ch4).any(), "NaN in y_ch4"
    assert not torch.isnan(R).any(), "NaN in R"
    assert not torch.isnan(Q_mix).any(), "NaN in Q_mix"

    tr_ds = TensorDataset(q_in[:n_train], v_in[:n_train], mu[:n_train], y_ch4[:n_train], R[:n_train], Q_mix[:n_train])
    va_ds = TensorDataset(q_in[n_train:], v_in[n_train:], mu[n_train:], y_ch4[n_train:], R[n_train:], Q_mix[n_train:])
    tr_loader = DataLoader(tr_ds, batch_size=BATCH_SIZE, shuffle=True, drop_last=False)

    model = PIMIONet(mu_base=mu_base, latent_dim=128)
    n_params = sum(p.numel() for p in model.parameters())
    print(f"PI-MIONet parameters: {n_params:,} | Train: {n_train}, Val: {n_val} | Epochs: {EPOCHS}", flush=True)

    opt = torch.optim.AdamW(model.parameters(), lr=LR, weight_decay=WEIGHT_DECAY)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=EPOCHS, eta_min=2e-5)

    history = {"epoch": [], "train_loss": [], "val_loss": [], "train_mb": [], "val_mb": [], "val_y_rmse_pp": []}
    best_val = float("inf")
    best_state = None

    t0 = time.perf_counter()
    va_q, va_v, va_mu, va_y, va_R, va_Q = [x for x in va_ds.tensors]
    va_t = t_grid.unsqueeze(0).expand(va_q.shape[0], -1)

    for ep in range(1, EPOCHS + 1):
        model.train()
        tr_tot, tr_mb, n_b = 0.0, 0.0, 0
        for bq, bv, bmu, by, bR, bQ in tr_loader:
            opt.zero_grad()
            bt = t_grid.unsqueeze(0).expand(bq.shape[0], -1)
            yp, Rp, Qp = model(bq, bv, bmu, bt, bq, bv)
            loss, parts = compute_physics_loss(yp, Rp, Qp, by, bR, bQ, t_grid, bmu[:, 6], bq)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 2.0)
            opt.step()
            tr_tot += float(loss.item()) * bq.shape[0]
            tr_mb += parts["loss_MB"] * bq.shape[0]
            n_b += bq.shape[0]
        sched.step()

        model.eval()
        with torch.no_grad():
            yp_v, Rp_v, Qp_v = model(va_q, va_v, va_mu, va_t, va_q, va_v)
            v_loss, v_parts = compute_physics_loss(yp_v, Rp_v, Qp_v, va_y, va_R, va_Q, t_grid, va_mu[:, 6], va_q)
            v_loss_f = float(v_loss.item())
            v_rmse_pp = float(torch.sqrt(torch.mean((yp_v - va_y) ** 2)).item() * 100.0)

        history["epoch"].append(ep)
        history["train_loss"].append(tr_tot / n_b)
        history["val_loss"].append(v_loss_f)
        history["train_mb"].append(tr_mb / n_b)
        history["val_mb"].append(v_parts["loss_MB"])
        history["val_y_rmse_pp"].append(v_rmse_pp)

        if v_loss_f < best_val:
            best_val = v_loss_f
            best_state = {k: v.cpu().clone() for k, v in model.state_dict().items()}

        if ep % 50 == 0 or ep == 1 or ep == EPOCHS:
            el = time.perf_counter() - t0
            print(
                f"Epoch {ep:4d}/{EPOCHS} ({el:5.1f}s) | tr={tr_tot/n_b:.5f} va={v_loss_f:.5f} "
                f"| mb_va={v_parts['loss_MB']:.5f} | val_CH4_RMSE={v_rmse_pp:.3f} pp",
                flush=True,
            )

    train_time_s = time.perf_counter() - t0
    model.load_state_dict(best_state)
    torch.save({
        "state_dict": best_state,
        "mu_base": mu_base,
        "t_grid": t_grid,
        "latent_dim": 128,
        "n_params": n_params,
        "train_time_s": train_time_s,
        "best_val_loss": best_val,
    }, CKPT_PATH)
    print(f"Saved best checkpoint to {CKPT_PATH} (best_val={best_val:.6f}, train_time={train_time_s:.2f}s)", flush=True)
    return model, t_grid.numpy(), mu_base.numpy(), history, train_time_s, gen_time_s, n_train, n_val, n_params


def evaluate_zero_shot(model, t_grid_np, mu_base_np, history, train_time_s, gen_time_s, n_train, n_val, n_params):
    print("\n=== ZERO-SHOT EVALUATION ON ALL 8 REAL EXPERIMENTAL SHEETS (1 Hz, 18,001 pts) ===", flush=True)
    model.eval()

    with open(RESULTS_V3_JSON, "r") as f:
        d_v3 = json.load(f)
    p = d_v3["params_v3_B1"]
    params_b1 = v3.BidisperseV3Params(
        k_a=float(p["k_a_s_inv"]),
        d_m_eff=float(p["d_m_eff_s_inv"]),
        beta=float(p["beta"]),
        alpha_L=float(p["alpha_L_m"]),
        f_a=float(p["f_a"]),
        f_dead=float(p["f_dead"]),
        r_n2=float(p["r_n2"]),
        eta_flow=float(p["eta_flow"]),
        gcf_ch4=float(p["gcf_ch4"]),
    )

    sheets = fv.load_all_sheets()
    mu_t = torch.from_numpy(mu_base_np).float().unsqueeze(0)  # (1, 7)

    case_results = {}
    bdf_times = []
    op_1hz_times = []
    op_grid_times = []

    # Warm up PyTorch inference
    with torch.no_grad():
        dummy_q = torch.full((1, len(t_grid_np)), 60.0)
        dummy_v = torch.linspace(0.0, 18000.0, len(t_grid_np)).unsqueeze(0)
        dummy_t = torch.from_numpy(t_grid_np).float().unsqueeze(0)
        _ = model(dummy_q, dummy_v, mu_t, dummy_t, dummy_q, dummy_v)

    for name in fv.SHEET_NAMES:
        s = sheets[name]
        t_exp = s["t"].astype(np.float64)
        t_rel = t_exp - t_exp[0]
        q_exp = s["q_in"].astype(np.float64)
        ch4_exp = s["ch4"].astype(np.float64)
        r_exp = s["r_exp"].astype(np.float64)

        # 1. Run exact v3 BDF solver (nx=40) and time it
        t0 = time.perf_counter()
        sol = v3.simulate_v3(t_exp, q_exp, params_b1, nx=40, t_eval=t_exp)
        t_bdf = time.perf_counter() - t0
        bdf_times.append(t_bdf)

        ch4_bdf = sol["ch4_pct"]
        R_bdf = sol["R_sim"]
        Q_bdf = sol["Q_mix"]

        # 2. Prepare inputs for PI-MIONet (Branch 1 on t_grid, Trunk on full 1 Hz 18,001 pts)
        v_full = np.r_[0.0, np.cumsum(0.5 * (q_exp[:-1] + q_exp[1:]) * (1.0 / 60.0))]
        q_grid = np.interp(t_grid_np, t_rel, q_exp)
        v_grid = np.interp(t_grid_np, t_rel, v_full)

        q_grid_t = torch.from_numpy(q_grid).float().unsqueeze(0)
        v_grid_t = torch.from_numpy(v_grid).float().unsqueeze(0)
        t_1hz_t = torch.from_numpy(t_rel).float().unsqueeze(0)
        q_1hz_t = torch.from_numpy(q_exp).float().unsqueeze(0)
        v_1hz_t = torch.from_numpy(v_full).float().unsqueeze(0)
        t_grid_t = torch.from_numpy(t_grid_np).float().unsqueeze(0)

        # Time 241-pt grid inference (average of 20 runs)
        t0 = time.perf_counter()
        with torch.no_grad():
            for _ in range(20):
                _ = model(q_grid_t, v_grid_t, mu_t, t_grid_t, q_grid_t, v_grid_t)
        t_op_grid = (time.perf_counter() - t0) / 20.0
        op_grid_times.append(t_op_grid)

        # Time full 1 Hz (18,001-pt) inference (average of 5 runs)
        t0 = time.perf_counter()
        with torch.no_grad():
            for _ in range(5):
                y_op_t, R_op_t, Q_op_t = model(q_grid_t, v_grid_t, mu_t, t_1hz_t, q_1hz_t, v_1hz_t)
        t_op_1hz = (time.perf_counter() - t0) / 5.0
        op_1hz_times.append(t_op_1hz)

        ch4_op = y_op_t[0].numpy() * 100.0
        R_op = R_op_t[0].numpy()
        Q_op = Q_op_t[0].numpy()

        # Outlet mass-balance check on 1 Hz PI-MIONet prediction
        cum_ch4_from_flux = np.r_[0.0, np.cumsum(0.5 * ((Q_op[:-1] * ch4_op[:-1]/100.0) + (Q_op[1:] * ch4_op[1:]/100.0)) / (60.0 * MINF_ML))]
        mb_rel_err = float(np.abs(R_op[-1] - cum_ch4_from_flux[-1]) / max(R_op[-1], 1e-6))
        mono_viol = float(np.max(np.maximum(0.0, -np.diff(R_op))))

        m = {
            "bdf_vs_exp": {
                "r2_ch4": r2_score(ch4_exp, ch4_bdf),
                "r2_R": r2_score(r_exp, R_bdf),
                "ch4_rmse_pp": rmse(ch4_exp, ch4_bdf),
            },
            "op_vs_bdf": {
                "r2_ch4": r2_score(ch4_bdf, ch4_op),
                "r2_R": r2_score(R_bdf, R_op),
                "ch4_rmse_pp": rmse(ch4_bdf, ch4_op),
                "R_rmse": rmse(R_bdf, R_op),
            },
            "op_vs_exp": {
                "r2_ch4": r2_score(ch4_exp, ch4_op),
                "r2_R": r2_score(r_exp, R_op),
                "ch4_rmse_pp": rmse(ch4_exp, ch4_op),
            },
            "physics": {
                "ic_y0": float(ch4_op[0]),
                "ic_R0": float(R_op[0]),
                "mb_outlet_rel_err": mb_rel_err,
                "max_mono_violation": mono_viol,
                "bdf_ch4_mb_rel_err": float(sol["ch4_mb_rel_err"]),
            },
            "timing": {
                "bdf_s": t_bdf,
                "op_grid_ms": t_op_grid * 1000.0,
                "op_1hz_ms": t_op_1hz * 1000.0,
            },
            # Store subsampled curves (every 30s = 601 pts) for crisp plotting
            "plot_data": {
                "t_s": t_rel[::30].tolist(),
                "ch4_exp": ch4_exp[::30].tolist(),
                "r_exp": r_exp[::30].tolist(),
                "ch4_bdf": ch4_bdf[::30].tolist(),
                "r_bdf": R_bdf[::30].tolist(),
                "ch4_op": ch4_op[::30].tolist(),
                "r_op": R_op[::30].tolist(),
            },
        }
        case_results[name] = m
        print(
            f"{name:10s} | BDF vs Exp R2={m['bdf_vs_exp']['r2_ch4']:.4f} | "
            f"Op vs BDF R2(CH4)={m['op_vs_bdf']['r2_ch4']:.5f} R2(R)={m['op_vs_bdf']['r2_R']:.5f} RMSE={m['op_vs_bdf']['ch4_rmse_pp']:.2f}pp | "
            f"Op vs Exp R2(CH4)={m['op_vs_exp']['r2_ch4']:.4f} | MB_err={mb_rel_err:.4f} | BDF={t_bdf:.2f}s OpGrid={t_op_grid*1e3:.2f}ms Op1Hz={t_op_1hz*1e3:.1f}ms",
            flush=True,
        )

    # 100-case batch speed benchmark (241-pt grid & 1 Hz)
    q100 = torch.full((100, len(t_grid_np)), 60.0)
    v100 = torch.linspace(0.0, 18000.0, len(t_grid_np)).unsqueeze(0).expand(100, -1)
    t100 = torch.from_numpy(t_grid_np).float().unsqueeze(0).expand(100, -1)
    mu100 = mu_t.expand(100, -1)
    with torch.no_grad():
        _ = model(q100, v100, mu100, t100, q100, v100)  # warmup
        t0 = time.perf_counter()
        for _ in range(10):
            _ = model(q100, v100, mu100, t100, q100, v100)
        batch100_grid_ms = (time.perf_counter() - t0) / 10.0 * 1000.0

    mean_bdf_s = float(np.mean(bdf_times))
    mean_op_grid_ms = float(np.mean(op_grid_times) * 1000.0)
    mean_op_1hz_ms = float(np.mean(op_1hz_times) * 1000.0)

    summary = {
        "n_train": n_train,
        "n_val": n_val,
        "n_params": n_params,
        "dataset_gen_time_s": gen_time_s,
        "train_time_s": train_time_s,
        "epochs": EPOCHS,
        "mean_bdf_vs_exp_r2_ch4": float(np.mean([case_results[k]["bdf_vs_exp"]["r2_ch4"] for k in fv.SHEET_NAMES])),
        "mean_op_vs_bdf_r2_ch4": float(np.mean([case_results[k]["op_vs_bdf"]["r2_ch4"] for k in fv.SHEET_NAMES])),
        "mean_op_vs_bdf_r2_R": float(np.mean([case_results[k]["op_vs_bdf"]["r2_R"] for k in fv.SHEET_NAMES])),
        "mean_op_vs_bdf_rmse_pp": float(np.mean([case_results[k]["op_vs_bdf"]["ch4_rmse_pp"] for k in fv.SHEET_NAMES])),
        "mean_op_vs_exp_r2_ch4": float(np.mean([case_results[k]["op_vs_exp"]["r2_ch4"] for k in fv.SHEET_NAMES])),
        "mean_op_vs_exp_rmse_pp": float(np.mean([case_results[k]["op_vs_exp"]["ch4_rmse_pp"] for k in fv.SHEET_NAMES])),
        "timing": {
            "mean_bdf_s": mean_bdf_s,
            "total_8cases_bdf_s": float(np.sum(bdf_times)),
            "mean_op_grid_ms": mean_op_grid_ms,
            "mean_op_1hz_ms": mean_op_1hz_ms,
            "batch100_grid_ms": batch100_grid_ms,
            "speedup_single_grid_x": (mean_bdf_s * 1000.0) / mean_op_grid_ms,
            "speedup_single_1hz_x": (mean_bdf_s * 1000.0) / mean_op_1hz_ms,
            "speedup_batch100_grid_x": (mean_bdf_s * 100.0 * 1000.0) / batch100_grid_ms,
        },
    }

    print("\n=== SUMMARY ===", flush=True)
    print(json.dumps(summary, indent=2, ensure_ascii=False), flush=True)

    with open(RESULTS_JSON, "w") as f:
        json.dump({"summary": summary, "cases": case_results, "history": history}, f, indent=2, ensure_ascii=False)
    print(f"Saved full benchmark report to {RESULTS_JSON}", flush=True)


if __name__ == "__main__":
    out = train_model()
    evaluate_zero_shot(*out)
