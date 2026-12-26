#!/usr/bin/env python3
"""
Generate 2 publication-grade 4x3 spatiotemporal cloud-map comparison figures:
  1. fig_st_cloud_ch4.png: Gas-phase CH4 mole fraction y_CH4(x/L, t) (%)
  2. fig_st_cloud_qm.png:  Micropore residual adsorbed fraction q_m / q_40 (x/L, t) (%)
For 4 representative unseen experimental cases: constant, cp, sin120, ld120.
"""
import json
import os
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

OUT_DIR = "/workspace/n2ecbm-neural-operator"
RESULTS_JSON = os.path.join(OUT_DIR, "st_benchmark_results.json")
FIG_CH4 = os.path.join(OUT_DIR, "fig_st_cloud_ch4.png")
FIG_QM = os.path.join(OUT_DIR, "fig_st_cloud_qm.png")

plt.rcParams["font.sans-serif"] = ["Noto Sans CJK SC", "WenQuanYi Micro Hei", "SimHei", "DejaVu Sans"]
plt.rcParams["axes.unicode_minus"] = False

ROW_CASES = ["constant", "cp", "sin120", "ld120"]
ROW_LABELS = {
    "constant": "constant\n(恒流 60 mL/min)",
    "cp": "cp\n(恒压 ~500 mL/min)",
    "sin120": "sin120\n(正弦 0–120)",
    "ld120": "ld120\n(阶跃 0–120)",
}


def make_cloud_fig(
    data,
    field_key_bdf: str,
    field_key_op: str,
    metric_key: str,
    title_main: str,
    cbar_main_label: str,
    cbar_err_label: str,
    cmap_main: str,
    err_vmax: float,
    out_path: str,
):
    t_min = np.array(data["t_grid_s"]) / 60.0  # (101,)
    x_grid = np.array(data["x_grid"])          # (40,)
    T, X = np.meshgrid(t_min, x_grid)          # (40, 101)

    fig, axes = plt.subplots(4, 3, figsize=(15.2, 11.8), sharex=True, sharey=True)
    fig.subplots_adjust(left=0.095, right=0.90, top=0.895, bottom=0.06, wspace=0.14, hspace=0.20)

    col_titles = [
        "v3 机理 BDF 真值",
        "PI-MIONet 神经算子零样本预测",
        "绝对误差 |预测 − 真值| (pp)",
    ]

    im_main = None
    im_err = None

    for r, name in enumerate(ROW_CASES):
        c = data["cases"][name]
        Z_bdf = np.array(c["fields"][field_key_bdf]).T  # (40, 101)
        Z_op = np.array(c["fields"][field_key_op]).T    # (40, 101)
        Z_err = np.abs(Z_op - Z_bdf)
        m = c[metric_key]

        ax0, ax1, ax2 = axes[r, 0], axes[r, 1], axes[r, 2]

        im_main = ax0.contourf(T, X, Z_bdf, levels=np.linspace(0, 100, 41), cmap=cmap_main, vmin=0, vmax=100)
        cs0 = ax0.contour(T, X, Z_bdf, levels=[20, 50, 80], colors="white", linewidths=1.1, linestyles=["--", "-", ":"])
        ax0.clabel(cs0, fmt="%d%%", fontsize=7.8, inline=True, inline_spacing=2)

        ax1.contourf(T, X, Z_op, levels=np.linspace(0, 100, 41), cmap=cmap_main, vmin=0, vmax=100)
        cs1 = ax1.contour(T, X, Z_op, levels=[20, 50, 80], colors="white", linewidths=1.1, linestyles=["--", "-", ":"])
        ax1.clabel(cs1, fmt="%d%%", fontsize=7.8, inline=True, inline_spacing=2)
        ax1.text(
            0.97, 0.08,
            f"R² = {m['r2']:.4f}\nRMSE = {m['rmse_pp']:.2f} pp",
            transform=ax1.transAxes, ha="right", va="bottom", fontsize=8.5, fontweight="bold",
            color="#0F172A",
            bbox=dict(boxstyle="round,pad=0.28", fc="white", ec="#94A3B8", alpha=0.90),
        )

        im_err = ax2.contourf(T, X, Z_err, levels=np.linspace(0, err_vmax, 31), cmap="magma_r", vmin=0, vmax=err_vmax, extend="max")
        ax2.text(
            0.97, 0.08,
            f"Max |Δ| = {np.max(Z_err):.2f} pp\nMean |Δ| = {np.mean(Z_err):.2f} pp",
            transform=ax2.transAxes, ha="right", va="bottom", fontsize=8.3,
            color="#0F172A",
            bbox=dict(boxstyle="round,pad=0.28", fc="white", ec="#CBD5E1", alpha=0.90),
        )

        ax0.set_ylabel(f"{ROW_LABELS[name]}\n轴向位置 x/L", fontsize=9.2, fontweight="bold")
        for ax in (ax0, ax1, ax2):
            ax.set_xlim(0, 300)
            ax.set_ylim(0, 1)
            ax.tick_params(labelsize=8.5)
            if r == 0:
                pass
            if r == 3:
                ax.set_xlabel("注氮时间 t (min)", fontsize=9.5)

        if r == 0:
            ax0.set_title(col_titles[0], fontsize=11, fontweight="bold", pad=8)
            ax1.set_title(col_titles[1], fontsize=11, fontweight="bold", pad=8)
            ax2.set_title(col_titles[2], fontsize=11, fontweight="bold", pad=8)

    # Shared colorbars on the right side (stacked cleanly: top half main, bottom half error)
    cax_main = fig.add_axes([0.92, 0.49, 0.016, 0.40])
    cb_main = fig.colorbar(im_main, cax=cax_main)
    cb_main.set_label(cbar_main_label, fontsize=9.5, fontweight="bold")
    cb_main.ax.tick_params(labelsize=8.5)

    cax_err = fig.add_axes([0.92, 0.06, 0.016, 0.36])
    cb_err = fig.colorbar(im_err, cax=cax_err)
    cb_err.set_label(cbar_err_label, fontsize=9.5, fontweight="bold")
    cb_err.ax.tick_params(labelsize=8.5)

    fig.suptitle(title_main, fontsize=13.0, fontweight="bold", y=0.965)
    fig.savefig(out_path, dpi=240)
    plt.close(fig)
    print(f"Saved {out_path}")


def main():
    with open(RESULTS_JSON, "r") as f:
        data = json.load(f)
    s = data["summary"]
    tm = s["timing"]

    make_cloud_fig(
        data,
        field_key_bdf="y_bdf",
        field_key_op="y_op",
        metric_key="y_ch4_field",
        title_main=(
            f"颗粒煤双孔扩散 PI-MIONet 气相 CH$_4$ 浓度时空云图零样本对比（101×40 网格）\n"
            f"全 8 工况均值：R² = {s['mean_y_ch4_r2']:.4f}，RMSE = {s['mean_y_ch4_rmse_pp']:.2f} pp | "
            f"2D 全场推理 {tm['mean_op_2d_ms']:.2f} ms vs BDF {tm['mean_bdf_s']*1000:.0f} ms（{tm['speedup_2d_x']:.0f}× 加速）"
        ),
        cbar_main_label="气相 CH$_4$ 摩尔分数 (%)",
        cbar_err_label="绝对误差 |ΔCH$_4$%| (pp)",
        cmap_main="viridis",
        err_vmax=6.0,
        out_path=FIG_CH4,
    )

    make_cloud_fig(
        data,
        field_key_bdf="qm_bdf",
        field_key_op="qm_op",
        metric_key="qm_norm_field",
        title_main=(
            f"颗粒煤双孔扩散 PI-MIONet 微孔残余吸附率时空云图零样本对比（$\\bar{{q}}_{{m,\\mathrm{{CH}}_4}}/q_{{4,0}}$）\n"
            f"全 8 工况均值：R² = {s['mean_qm_norm_r2']:.4f}，RMSE = {s['mean_qm_norm_rmse_pp']:.2f} pp | "
            f"清晰刻画微孔慢解吸前缘滞后于粒间气相突破前缘的双尺度特征"
        ),
        cbar_main_label="微孔残余 CH$_4$ 吸附率 (%)",
        cbar_err_label="绝对误差 |Δq$_m$| (pp)",
        cmap_main="plasma",
        err_vmax=6.0,
        out_path=FIG_QM,
    )


if __name__ == "__main__":
    main()
