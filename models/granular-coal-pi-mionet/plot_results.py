#!/usr/bin/env python3
"""
Generate 2 publication-grade Chinese verification figures for Stage 1 PI-MIONet:
  1. fig_pi_mionet_8cases.png: 2x4 grid of all 8 experimental cases (Exp vs v3 BDF vs PI-MIONet)
  2. fig_pi_mionet_speed_loss.png: 2-panel training/physics loss convergence + runtime speedup (log scale)
"""
import json
import os
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

OUT_DIR = "/workspace/n2ecbm-neural-operator"
RESULTS_JSON = os.path.join(OUT_DIR, "benchmark_results.json")
FIG_8CASES = os.path.join(OUT_DIR, "fig_pi_mionet_8cases.png")
FIG_SPEED_LOSS = os.path.join(OUT_DIR, "fig_pi_mionet_speed_loss.png")

plt.rcParams["font.sans-serif"] = ["Noto Sans CJK SC", "WenQuanYi Micro Hei", "SimHei", "DejaVu Sans"]
plt.rcParams["axes.unicode_minus"] = False
plt.rcParams["figure.dpi"] = 220

CASE_ORDER = ["constant", "cp", "sin120", "sin100", "sin80", "ld120", "ld100", "ld80"]
CASE_TITLES = {
    "constant": "constant（恒流 60 mL/min）",
    "cp": "cp（恒压高流 ~500 mL/min）",
    "sin120": "sin120（正弦 0–120 mL/min）",
    "sin100": "sin100（正弦 20–100 mL/min）",
    "sin80": "sin80（正弦 40–80 mL/min）",
    "ld120": "ld120（阶跃 0–120 mL/min）",
    "ld100": "ld100（阶跃 20–100 mL/min）",
    "ld80": "ld80（阶跃 40–80 mL/min）",
}


def main():
    with open(RESULTS_JSON, "r") as f:
        data = json.load(f)
    summary = data["summary"]
    cases = data["cases"]
    hist = data["history"]

    # Print physics constraints table
    print("=== Physics Constraints Verification ===")
    for name in CASE_ORDER:
        ph = cases[name]["physics"]
        print(f"  {name:10s}: y0={ph['ic_y0']:.4f}%, R0={ph['ic_R0']:.6f}, mb_err={ph['mb_outlet_rel_err']:.4f}, mono_viol={ph['max_mono_violation']:.2e}")

    # --- Figure 1: 2x4 grid of all 8 unseen experimental cases ---
    fig, axes = plt.subplots(2, 4, figsize=(17.5, 8.4), sharex=True)
    fig.subplots_adjust(left=0.055, right=0.955, top=0.84, bottom=0.09, wspace=0.31, hspace=0.30)

    c_exp = "#8A8F98"
    c_bdf = "#1F2937"
    c_op = "#0284C7"
    c_r_bdf = "#D97706"
    c_r_op = "#EA580C"

    handles_legend = None
    labels_legend = None

    for idx, name in enumerate(CASE_ORDER):
        ax = axes[idx // 4, idx % 4]
        ax2 = ax.twinx()
        c = cases[name]
        pd = c["plot_data"]
        t_min = np.array(pd["t_s"]) / 60.0

        l1 = ax.scatter(t_min[::4], np.array(pd["ch4_exp"])[::4], s=8, color=c_exp, alpha=0.55, label="实验 CH$_4$%", zorder=1)
        l2, = ax.plot(t_min, pd["ch4_bdf"], color=c_bdf, ls="--", lw=1.8, label="v3 机理 BDF（CH$_4$%）", zorder=3)
        l3, = ax.plot(t_min, pd["ch4_op"], color=c_op, ls="-", lw=2.0, alpha=0.92, label="PI-MIONet 神经算子（CH$_4$%）", zorder=4)

        l4, = ax2.plot(t_min, np.array(pd["r_bdf"]) * 100.0, color=c_r_bdf, ls=":", lw=1.6, label="v3 机理 BDF（采出率 R）", zorder=2)
        l5, = ax2.plot(t_min, np.array(pd["r_op"]) * 100.0, color=c_r_op, ls="-.", lw=1.6, alpha=0.9, label="PI-MIONet 神经算子（采出率 R）", zorder=3)

        if handles_legend is None:
            handles_legend = [l1, l2, l3, l4, l5]
            labels_legend = [h.get_label() for h in handles_legend]

        ax.set_title(CASE_TITLES[name], fontsize=10.5, fontweight="bold", pad=6)
        ax.set_ylim(-3, 105)
        ax2.set_ylim(-3, 105)
        ax.set_xlim(0, 300)
        ax.grid(True, ls="--", alpha=0.28)
        ax.tick_params(labelsize=8.5)
        ax2.tick_params(labelsize=8.5, colors="#B45309")

        if idx % 4 == 0:
            ax.set_ylabel("出口 CH$_4$ 浓度 (%)", fontsize=9.5, color="#0F172A")
        if idx % 4 == 3:
            ax2.set_ylabel("累计 CH$_4$ 采出率 R (%)", fontsize=9.5, color="#B45309")
        if idx // 4 == 1:
            ax.set_xlabel("注氮时间 t (min)", fontsize=9.5)

        r2_op_bdf = c["op_vs_bdf"]["r2_ch4"]
        r2_op_exp = c["op_vs_exp"]["r2_ch4"]
        rmse_pp = c["op_vs_bdf"]["ch4_rmse_pp"]
        box_txt = (
            f"算子 vs BDF: R²={r2_op_bdf:.4f}\n"
            f"算子 vs 实验: R²={r2_op_exp:.4f}\n"
            f"RMSE={rmse_pp:.2f} pp"
        )
        ax.text(
            0.97, 0.56, box_txt,
            transform=ax.transAxes, ha="right", va="center", fontsize=8.0,
            bbox=dict(boxstyle="round,pad=0.3", fc="white", ec="#CBD5E1", alpha=0.90),
        )

    fig.suptitle(
        f"颗粒煤双孔扩散 PI-MIONet 神经算子零样本泛化验证（全 8 组真实实验工况，1 Hz）\n"
        f"均值：算子 vs BDF R²(CH$_4$%) = {summary['mean_op_vs_bdf_r2_ch4']:.4f}，R²(R) = {summary['mean_op_vs_bdf_r2_R']:.4f} | "
        f"算子 vs 实验 R²(CH$_4$%) = {summary['mean_op_vs_exp_r2_ch4']:.4f}（BDF 基准 = {summary['mean_bdf_vs_exp_r2_ch4']:.4f}）",
        fontsize=12.5, fontweight="bold", y=0.975,
    )
    fig.legend(
        handles_legend, labels_legend, loc="upper center", ncol=5,
        bbox_to_anchor=(0.5, 0.905), frameon=True, framealpha=0.95, fontsize=9.2,
    )
    fig.savefig(FIG_8CASES, dpi=240)
    plt.close(fig)

    # --- Figure 2: 2-panel training/physics loss + runtime speedup ---
    fig2, (axL, axR) = plt.subplots(1, 2, figsize=(13.4, 5.4))
    fig2.subplots_adjust(left=0.07, right=0.97, top=0.83, bottom=0.16, wspace=0.25)

    ep = np.array(hist["epoch"])
    axL.semilogy(ep, hist["train_loss"], color="#0284C7", lw=2.0, label="训练集总损失（数据+物理）")
    axL.semilogy(ep, hist["val_loss"], color="#DC2626", lw=2.0, ls="--", label="验证集总损失（纯合成验证集）")
    axL.semilogy(ep, hist["train_mb"], color="#059669", lw=1.6, alpha=0.85, label="训练集出口质量守恒残差 L_MB")
    axL.semilogy(ep, hist["val_mb"], color="#D97706", lw=1.6, ls=":", alpha=0.9, label="验证集出口质量守恒残差 L_MB")
    axL.set_title("(a) PI-MIONet 训练/验证总损失与质量守恒物理残差收敛曲线", fontsize=11, fontweight="bold", pad=8)
    axL.set_xlabel("训练轮次 Epoch", fontsize=10)
    axL.set_ylabel("损失值（对数坐标）", fontsize=10)
    axL.grid(True, which="both", ls="--", alpha=0.3)
    axL.legend(loc="upper right", fontsize=8.8, framealpha=0.94)

    tm = summary["timing"]
    labels = [
        "v3 BDF 求解器\n(单工况, nx=40)",
        "PI-MIONet\n(单工况 1 Hz\n18,001 点)",
        "PI-MIONet\n(单工况 241 点)",
        "PI-MIONet\n(100 工况批推理\n均摊单工况)",
    ]
    vals_ms = [
        tm["mean_bdf_s"] * 1000.0,
        tm["mean_op_1hz_ms"],
        tm["mean_op_grid_ms"],
        tm["batch100_grid_ms"] / 100.0,
    ]
    colors = ["#334155", "#0284C7", "#0EA5E9", "#10B981"]
    x = np.arange(len(labels))
    bars = axR.bar(x, vals_ms, width=0.54, color=colors, edgecolor="#0F172A", linewidth=0.8)
    axR.set_yscale("log")
    axR.set_ylim(0.08, 18000)
    axR.set_xticks(x)
    axR.set_xticklabels(labels, fontsize=8.8)
    axR.set_ylabel("单工况推理耗时 (ms，对数坐标)", fontsize=10)
    axR.set_title("(b) 推理耗时与加速比对比（8 核 CPU 实测）", fontsize=11, fontweight="bold", pad=8)
    axR.grid(True, axis="y", which="both", ls="--", alpha=0.3)

    annots = [
        f"{vals_ms[0]:.0f} ms\n(1× 基准)",
        f"{vals_ms[1]:.2f} ms\n({tm['speedup_single_1hz_x']:.0f}× 加速)",
        f"{vals_ms[2]:.2f} ms\n({tm['speedup_single_grid_x']:.0f}× 加速)",
        f"{vals_ms[3]:.3f} ms\n({tm['speedup_batch100_grid_x']:,.0f}× 加速)",
    ]
    for b, txt in zip(bars, annots):
        h = b.get_height()
        axR.text(
            b.get_x() + b.get_width() / 2.0, h * 1.32, txt,
            ha="center", va="bottom", fontsize=8.8, fontweight="bold", color="#0F172A",
        )

    fig2.suptitle(
        f"阶段 1 颗粒煤 PI-MIONet 收敛性与推理加速验证（参数量 {summary['n_params']:,}，训练耗时 {summary['train_time_s']:.1f} s）",
        fontsize=12.5, fontweight="bold", y=0.955,
    )
    fig2.savefig(FIG_SPEED_LOSS, dpi=240)
    plt.close(fig2)
    print("Generated both figures successfully.")


if __name__ == "__main__":
    main()
