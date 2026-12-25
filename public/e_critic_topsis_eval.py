#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
经济约束耦合的改进 CRITIC–TOPSIS 跨阶段统一评价模型 (E-CRITIC-TOPSIS)
====================================================================
用于《第4章 周期变流注氮驱替含瓦斯煤体实验研究》第 4.4 节定量评价：
1. 五阶段多重共线性诊断（Pearson 相关系数矩阵）；
2. 改进 CRITIC 客观赋权（以 |r_jk| 修正负相关冲突性）；
3. 加权 TOPSIS 相对贴近度 C_{i,s}；
4. 数据驱动经济约束因子 Phi(GPR) 与跨阶段统一综合指数 E_{i,s}；
5. 两层客观分级体系：第一层为物理/经济盈亏硬边界 (GPR = 0 <=> INP = 3.43 mL N2/mL CH4)，
   第二层采用一维 Fisher-Jenks 最优自然断点动态规划 (最小化组内离差平方和 SDCM)
   确定盈利区 (k=3) 与亏损区 (k=2) 分级阈值，并输出方差拟合优度 GVF；
6. 与原论文 9 工况主观加权均值的 Spearman 秩相关一致性检验；
7. 20,000 次蒙特卡洛权重扰动全局胜率 P_opt 鲁棒性验证；
8. 一键生成出版级学术图（300 dpi PNG + 矢量 SVG）：
   - fig4_15_e_score_heatmap.{png,svg}
   - fig4_16_weights_mc_winrate.{png,svg}
"""

import argparse
import os
import sys
from pathlib import Path
import numpy as np
import pandas as pd
from scipy.stats import spearmanr
import matplotlib
# 仅在无图形界面的 Linux 服务器环境下自动切换为 Agg 后端
if sys.platform.startswith("linux") and not os.environ.get("DISPLAY") and not os.environ.get("WAYLAND_DISPLAY"):
    matplotlib.use("Agg")
import matplotlib.pyplot as plt
import matplotlib.font_manager as fm

# =============================================================================
# 1. 基础数据（严格对应原论文表 4.2、4.3、4.7、4.8、4.9 标准化得分与 GPR）
# =============================================================================
MODES = ["CP", "CF", "LD-100", "LD-80", "Sin-80", "Sin-100", "LD-120", "Sin-120"]

T0 = pd.DataFrame({
    "CCP": [1.0, 0.660, 0.555, 0.493, 0.343, 0.188, 0.0525, 0.0],
    "CNI": [0.0, 1.0,   1.0,   1.0,   1.0,   1.0,   1.0,    1.0],
    "ICP": [1.0, 0.912, 0.767, 0.681, 0.474, 0.260, 0.0725, 0.0],
    "INP": [1.0, 0.927, 0.802, 0.725, 0.526, 0.302, 0.0879, 0.0],
    "GPR": [-1.841, -1.737, -1.769, -1.788, -1.833, -1.880, -1.921, -1.937],
}, index=MODES)

S1 = pd.DataFrame({
    "CCP": [0.716, 0.246, 0.0995, 0.0,   0.558,  0.764, 1.0,   0.778],
    "TSC": [0.571, 0.0,   0.761,  0.571, 0.0238, 0.119, 1.0,   0.261],
    "CNI": [0.484, 1.0,   0.234,  0.829, 0.676,  0.635, 0.0,   0.686],
    "ICP": [0.467, 0.0,   0.449,  0.268, 0.0802, 0.176, 1.0,   0.264],
    "INP": [0.758, 0.951, 0.0,    0.573, 0.839,  0.940, 0.491, 1.0],
    "GPR": [0.0089, 0.0093, 0.0040, 0.0069, 0.0091, 0.0100, 0.0077, 0.0104],
}, index=MODES)

S2 = pd.DataFrame({
    "CCP": [1.0,   0.772, 0.370, 0.609, 0.358, 0.149, 0.0788, 0.0],
    "TSC": [0.0,   0.236, 0.841, 0.564, 0.651, 0.870, 1.0,    0.997],
    "CNI": [0.0,   0.372, 0.700, 0.440, 0.683, 0.852, 0.886,  1.0],
    "ICP": [0.0,   0.0753,0.813, 0.396, 0.306, 0.584, 1.0,    0.830],
    "INP": [0.414, 1.0,   0.709, 0.594, 0.553, 0.274, 0.0,    0.211],
    "GPR": [0.0278, 0.0405, 0.0252, 0.0268, 0.0217, 0.0134, 0.00810, 0.0107],
}, index=MODES)

S3 = pd.DataFrame({
    "CCP": [1.0,    0.602, 0.382, 0.295, 0.397, 0.338, 0.199, 0.0],
    "TSC": [0.0,    0.452, 0.754, 0.805, 0.721, 0.671, 0.725, 1.0],
    "CNI": [0.0,    0.371, 0.815, 0.806, 0.616, 0.556, 0.827, 1.0],
    "ICP": [0.0139, 0.100, 1.0,   0.715, 0.324, 0.0,   0.516, 0.601],
    "INP": [0.0,    0.446, 1.0,   0.939, 0.905, 0.476, 0.196, 0.789],
    "GPR": [-0.733, -0.552, -0.420, -0.410, -0.436, -0.482, -0.483, -0.363],
}, index=MODES)

S4 = pd.DataFrame({
    "CCP": [0.0,   0.272, 1.0,   0.732, 0.342, 0.287, 0.301, 0.730],
    "TSC": [1.0,   0.662, 0.173, 0.242, 0.379, 0.378, 0.127, 0.0],
    "CNI": [1.0,   0.775, 0.358, 0.348, 0.395, 0.418, 0.354, 0.0],
    "ICP": [1.0,   0.687, 0.682, 0.529, 0.339, 0.283, 0.0,   0.234],
    "INP": [0.565, 0.631, 1.0,   0.651, 0.136, 0.0797,0.0,   0.157],
    "GPR": [-1.145, -1.235, -1.378, -1.411, -1.427, -1.421, -1.453, -1.595],
}, index=MODES)

STAGES = {
    "T0(4h全周期)": T0,
    "S1(突破前)":   S1,
    "S2(高浓度)":   S2,
    "S3(中浓度)":   S3,
    "S4(低浓度)":   S4,
}

STAGE_SHORT = {
    "T0(4h全周期)": "T0\n(4h全周期)",
    "S1(突破前)":   "S1\n(突破前)",
    "S2(高浓度)":   "S2\n(高浓度)",
    "S3(中浓度)":   "S3\n(中浓度)",
    "S4(低浓度)":   "S4\n(低浓度)",
}

# 原论文 9 组主观工况权重（仅用于 Spearman 秩相关一致性对比）
ORIG_W_T0 = [
    {"CCP": 0.4, "ICP": 0.3,  "CNI": 0.15, "INP": 0.15},
    {"CCP": 0.4, "ICP": 0.3,  "CNI": 0.2,  "INP": 0.1},
    {"CCP": 0.4, "ICP": 0.3,  "CNI": 0.1,  "INP": 0.2},
    {"CCP": 0.4, "ICP": 0.15, "CNI": 0.3,  "INP": 0.15},
    {"CCP": 0.4, "ICP": 0.2,  "CNI": 0.3,  "INP": 0.1},
    {"CCP": 0.4, "ICP": 0.0,  "CNI": 0.3,  "INP": 0.2},  # 原表 4.1 笔误，权重和=0.90
    {"CCP": 0.4, "ICP": 0.15, "CNI": 0.15, "INP": 0.3},
    {"CCP": 0.4, "ICP": 0.1,  "CNI": 0.2,  "INP": 0.3},
    {"CCP": 0.4, "ICP": 0.2,  "CNI": 0.1,  "INP": 0.3},
]

ORIG_W_S = [
    {"CCP": 0.4, "ICP": 0.3,  "TSC": 0.1, "CNI": 0.1,  "INP": 0.1},
    {"CCP": 0.4, "ICP": 0.3,  "TSC": 0.0, "CNI": 0.15, "INP": 0.15},
    {"CCP": 0.4, "ICP": 0.3,  "TSC": 0.3, "CNI": 0.0,  "INP": 0.0},
    {"CCP": 0.4, "CNI": 0.3,  "TSC": 0.1, "ICP": 0.1,  "INP": 0.1},
    {"CCP": 0.4, "CNI": 0.3,  "TSC": 0.0, "ICP": 0.15, "INP": 0.15},
    {"CCP": 0.4, "CNI": 0.3,  "TSC": 0.3, "ICP": 0.0,  "INP": 0.0},
    {"CCP": 0.4, "INP": 0.3,  "TSC": 0.1, "ICP": 0.1,  "CNI": 0.1},
    {"CCP": 0.4, "INP": 0.3,  "TSC": 0.0, "ICP": 0.15, "CNI": 0.15},
    {"CCP": 0.4, "INP": 0.3,  "TSC": 0.3, "ICP": 0.0,  "CNI": 0.0},
]


# =============================================================================
# 2. 核心算法函数
# =============================================================================
def improved_critic_weights(Z: pd.DataFrame) -> pd.Series:
    """改进 CRITIC 客观赋权：使用 |r_jk| 度量指标间冲突性。"""
    sigma = Z.std(ddof=1)
    R = Z.corr().fillna(0.0)
    conflict = (1.0 - R.abs()).sum(axis=1)
    info = sigma * conflict
    return info / info.sum()


def topsis_scores(Z: pd.DataFrame, w: pd.Series) -> pd.Series:
    """加权 TOPSIS 相对贴近度 C_{i,s} ∈ [0, 1]。"""
    V = Z.mul(w, axis=1)
    d_plus = np.sqrt(((V - V.max(axis=0)) ** 2).sum(axis=1))
    d_minus = np.sqrt(((V - V.min(axis=0)) ** 2).sum(axis=1))
    return d_minus / (d_plus + d_minus)


def economic_factor(gpr: pd.Series, g0: float) -> pd.Series:
    """数据驱动经济约束因子 Phi(GPR)。"""
    return gpr.apply(lambda g: 1.0 if g > 0 else float(np.exp(g / g0)))


def fisher_jenks_1d(values: np.ndarray, k: int) -> dict:
    """
    一维精确 Fisher-Jenks 最优自然断点法（动态规划）：
    最小化组内离差平方和 SDCM = sum_{c=1}^k sum_{x in C_c} (x - mean(C_c))^2，
    返回按升序排列的簇列表、相邻簇边界中点阈值、SDCM、SDAM 及方差拟合优度 GVF。
    """
    x = np.sort(np.asarray(values, dtype=float))
    n = len(x)
    if k < 1 or k > n:
        raise ValueError(f"Invalid k={k} for n={n}")

    # 预计算区间 [i, j] 的离差平方和 sse[i, j]
    prefix_sum = np.concatenate([[0.0], np.cumsum(x)])
    prefix_sq = np.concatenate([[0.0], np.cumsum(x * x)])

    def interval_sse(i: int, j: int) -> float:
        cnt = j - i + 1
        s = prefix_sum[j + 1] - prefix_sum[i]
        sq = prefix_sq[j + 1] - prefix_sq[i]
        return max(0.0, float(sq - (s * s) / cnt))

    # 动态规划表 dp[c, j] = 将前 j+1 个样本分为 c+1 类的最小 SDCM
    dp = np.full((k, n), np.inf)
    back = np.zeros((k, n), dtype=int)

    for j in range(n):
        dp[0, j] = interval_sse(0, j)

    for c in range(1, k):
        for j in range(c, n):
            for i in range(c, j + 1):
                cost = dp[c - 1, i - 1] + interval_sse(i, j)
                if cost < dp[c, j]:
                    dp[c, j] = cost
                    back[c, j] = i

    # 回溯最优划分
    clusters = []
    end = n - 1
    for c in range(k - 1, 0, -1):
        start = back[c, end]
        clusters.append(x[start:end + 1])
        end = start - 1
    clusters.append(x[0:end + 1])
    clusters.reverse()

    # 相邻簇边界中点作为自然断点阈值（升序）
    cutoffs = [float(0.5 * (clusters[c][-1] + clusters[c + 1][0])) for c in range(k - 1)]
    sdcm = float(dp[k - 1, n - 1])
    sdam = interval_sse(0, n - 1)
    gvf = 1.0 - sdcm / sdam if sdam > 0 else 1.0

    return {
        "clusters": clusters,
        "cutoffs": cutoffs,
        "SDCM": sdcm,
        "SDAM": sdam,
        "GVF": gvf,
    }


def grade_E(e: float, gpr: float, t_profit_high: float, t_profit_low: float, t_loss: float) -> str:
    """
    两层客观分级体系：
    - 第一层：GPR = 0 (盈亏平衡点 INP = 3.43 mL N2/mL CH4) 划分盈利区与亏损区；
    - 第二层：各区内由 Fisher-Jenks 最优自然断点确定分级阈值。
    """
    if gpr > 0:
        if e >= t_profit_high:
            return "Ⅰ级"
        elif e >= t_profit_low:
            return "Ⅱ级"
        else:
            return "Ⅲ级"
    else:
        if e >= t_loss:
            return "Ⅳ级"
        else:
            return "Ⅴ级"


def monte_carlo_winrate(Z: pd.DataFrame, n_samples: int = 20000, seed: int = 42) -> pd.Series:
    """
    20,000 次蒙特卡洛权重扰动全局胜率 P_opt（TOPSIS）：
    在满足煤层气增产优先前提（w_CCP ~ Uniform(0.25, 0.55)）下，
    其余指标权重由对称 Dirichlet(1,...,1) 分配。
    """
    rng = np.random.default_rng(seed)
    cols = list(Z.columns)
    m, k = Z.shape
    X = Z.values

    # 保持与验证脚本完全一致的随机数流顺序
    _ = rng.dirichlet(np.ones(k), size=n_samples)
    ccp_idx = cols.index("CCP")
    w_ccp = rng.uniform(0.25, 0.55, size=n_samples)
    W_rest = rng.dirichlet(np.ones(k - 1), size=n_samples) * (1.0 - w_ccp)[:, None]

    W_con = np.zeros((n_samples, k))
    W_con[:, ccp_idx] = w_ccp
    rest_cols = [j for j in range(k) if j != ccp_idx]
    for idx_r, col_j in enumerate(rest_cols):
        W_con[:, col_j] = W_rest[:, idx_r]

    W2 = (W_con ** 2).T
    d_plus = np.sqrt(((X.max(axis=0) - X) ** 2) @ W2)
    d_minus = np.sqrt(((X - X.min(axis=0)) ** 2) @ W2)
    C_mc = d_minus / (d_plus + d_minus)
    winners = np.argmax(C_mc, axis=0)
    return pd.Series([(winners == i).mean() * 100.0 for i in range(m)], index=Z.index)


# =============================================================================
# 3. 出版级学术图绘制
# =============================================================================
def configure_matplotlib_fonts():
    """配置中英文字体，确保中文无缺字且负号正常显示。"""
    available = {f.name for f in fm.fontManager.ttflist}
    zh_candidates = ["PingFang SC", "Hiragino Sans GB", "STHeiti", "Arial Unicode MS", "Noto Sans CJK SC", "SimHei", "Microsoft YaHei", "WenQuanYi Micro Hei", "SimSun"]
    zh_font = next((f for f in zh_candidates if f in available), "DejaVu Sans")
    plt.rcParams.update({
        "font.family": "sans-serif",
        "font.sans-serif": [zh_font, "DejaVu Sans"],
        "axes.unicode_minus": False,
        "figure.dpi": 300,
        "savefig.dpi": 300,
        "axes.linewidth": 0.9,
        "xtick.major.width": 0.8,
        "ytick.major.width": 0.8,
        "xtick.direction": "in",
        "ytick.direction": "in",
        "font.size": 9.5,
    })
    return zh_font


def plot_fig4_15(E_matrix: pd.DataFrame, grade_matrix: pd.DataFrame,
                 t_profit_high: float, t_profit_low: float, t_loss: float, out_dir: Path):
    """图 4.15：8种注气模式 × 5阶段综合指数 E_{i,s} 热力图及阶段均值衰减曲线（Fisher-Jenks 分级）。"""
    fig, (ax1, ax2) = plt.subplots(
        1, 2, figsize=(11.4, 4.95),
        gridspec_kw={"width_ratios": [1.52, 1.05], "wspace": 0.28}
    )

    # --- 左图 (a): E_{i,s} 热力图 ---
    col_order = ["S1(突破前)", "S2(高浓度)", "S3(中浓度)", "S4(低浓度)", "T0(4h全周期)"]
    row_order = ["LD-100", "LD-80", "CF", "CP", "Sin-120", "Sin-80", "Sin-100", "LD-120"]
    data = E_matrix.loc[row_order, col_order].values

    im = ax1.imshow(data, cmap="YlGnBu", vmin=0.0, vmax=0.75, aspect="auto")

    for i, mode in enumerate(row_order):
        for j, st in enumerate(col_order):
            val = E_matrix.loc[mode, st]
            grd = grade_matrix.loc[mode, st]
            txt_color = "white" if val >= 0.44 else "#1A1A1A"
            weight = "bold" if val == E_matrix[st].max() else "normal"
            ax1.text(
                j, i, f"{val:.3f}\n({grd})",
                ha="center", va="center",
                color=txt_color, fontsize=8.0, fontweight=weight, linespacing=1.15
            )

    ax1.axvline(1.5, color="#D95F02", linestyle="--", linewidth=1.6)
    ax1.axvline(3.5, color="#4D4D4D", linestyle="-", linewidth=1.4)

    ax1.text(0.5, -0.78, "盈利高效区 (GPR > 0)", ha="center", va="center",
             fontsize=8.8, fontweight="bold", color="#1B7837")
    ax1.text(2.5, -0.78, "亏损低效区 (GPR ≤ 0)", ha="center", va="center",
             fontsize=8.8, fontweight="bold", color="#B2182B")
    ax1.text(4.0, -0.78, "全周期对照", ha="center", va="center",
             fontsize=8.5, fontweight="bold", color="#4D4D4D")

    ax1.set_xticks(range(len(col_order)))
    ax1.set_xticklabels([STAGE_SHORT[c] for c in col_order], fontsize=8.8)
    ax1.set_yticks(range(len(row_order)))
    ax1.set_yticklabels(row_order, fontsize=9.0, fontweight="bold")
    ax1.tick_params(top=False, bottom=True, left=True, right=False, length=3)
    ax1.set_title("(a) 跨阶段统一综合指数 $E_{i,s}$ 及 Fisher-Jenks 分级", fontsize=10.2, fontweight="bold", pad=22)

    cbar = fig.colorbar(im, ax=ax1, fraction=0.042, pad=0.025)
    cbar.set_label("综合指数 $E_{i,s}$", fontsize=9.0)
    cbar.ax.tick_params(labelsize=8.2, direction="out")

    # --- 右图 (b): 阶段均值衰减曲线与 Fisher-Jenks 客观阈值 ---
    conc_stages = ["S1(突破前)", "S2(高浓度)", "S3(中浓度)", "S4(低浓度)"]
    x_pos = np.arange(len(conc_stages))
    stage_means = [E_matrix[s].mean() for s in conc_stages]
    stage_maxs = [E_matrix[s].max() for s in conc_stages]
    t0_mean = E_matrix["T0(4h全周期)"].mean()

    ax2.axvspan(1.0, 2.0, color="#FDE0C2", alpha=0.55, zorder=0,
                label=r"最优停注窗口 ($\mathrm{CH_4} \approx 30\%$)")

    # Fisher-Jenks 客观分级阈值参考线（无重叠布局）
    ax2.axhline(t_profit_high, color="#1B7837", linestyle=":", linewidth=1.15, alpha=0.9)
    ax2.text(3.20, t_profit_high + 0.012, f"Ⅰ/Ⅱ级 ({t_profit_high:.4f})",
             fontsize=7.4, color="#1B7837", ha="right", va="bottom",
             bbox=dict(facecolor="white", edgecolor="none", alpha=0.75, pad=0.8))

    ax2.axhline(t_profit_low, color="#D95F02", linestyle="--", linewidth=1.1, alpha=0.88)
    ax2.text(-0.30, t_profit_low + 0.010, f"Ⅱ/Ⅲ级 ({t_profit_low:.4f})",
             fontsize=7.4, color="#D95F02", ha="left", va="bottom",
             bbox=dict(facecolor="white", edgecolor="none", alpha=0.75, pad=0.8))

    ax2.axhline(t_loss, color="#B2182B", linestyle="-.", linewidth=1.1, alpha=0.85)
    ax2.text(-0.30, t_loss - 0.012, f"Ⅳ/Ⅴ级 ({t_loss:.4f})",
             fontsize=7.4, color="#B2182B", ha="left", va="top",
             bbox=dict(facecolor="white", edgecolor="none", alpha=0.75, pad=0.8))

    ax2.axhline(t0_mean, color="#636363", linestyle=(0, (3, 2, 1, 2)), linewidth=1.0, alpha=0.8,
                label=f"T0 全周期均值 ({t0_mean:.3f})")

    # 绘制曲线
    ax2.plot(x_pos, stage_maxs, color="#2B8CBE", marker="s", markersize=5.5,
             linewidth=1.6, linestyle="--", label="阶段最优模式 $E_{\\max}$")
    ax2.plot(x_pos, stage_means, color="#084081", marker="o", markersize=6.5,
             linewidth=2.2, label="阶段均值 $\\overline{E}_s$")

    # 数值标注
    for xi, (ym, yx) in enumerate(zip(stage_means, stage_maxs)):
        dy_m = -14 if xi != 2 else -13
        dx_m = 0 if xi != 2 else -18
        ax2.annotate(f"{ym:.3f}", (xi, ym), textcoords="offset points",
                     xytext=(dx_m, dy_m), ha="center",
                     fontsize=8.2, fontweight="bold", color="#084081")
        ax2.annotate(f"{yx:.3f}", (xi, yx), textcoords="offset points",
                     xytext=(0, 7), ha="center",
                     fontsize=8.0, color="#2B8CBE")

    ax2.set_xticks(x_pos)
    ax2.set_xticklabels([STAGE_SHORT[s] for s in conc_stages], fontsize=8.8)
    ax2.set_xlim(-0.36, 3.28)
    ax2.set_ylim(0.0, 0.84)
    ax2.set_ylabel("综合评价指数 $E$", fontsize=9.5)
    ax2.set_title("(b) 阶段均值 $\\overline{E}_s$ 衰减与最优停注窗口", fontsize=10.2, fontweight="bold", pad=22)
    ax2.grid(axis="y", linestyle=":", alpha=0.45)
    ax2.spines["top"].set_visible(False)
    ax2.spines["right"].set_visible(False)
    ax2.legend(loc="lower left", fontsize=7.6, frameon=True, framealpha=0.92, edgecolor="#CCCCCC")

    fig.subplots_adjust(left=0.08, right=0.98, top=0.86, bottom=0.14)
    for ext in ("png", "svg"):
        fig.savefig(out_dir / f"fig4_15_e_score_heatmap.{ext}", dpi=300, bbox_inches="tight")
    return fig


def plot_fig4_16(weights_df: pd.DataFrame, winrate_df: pd.DataFrame, out_dir: Path):
    """图 4.16：各阶段改进 CRITIC 客观权重分布与 20,000 次蒙特卡洛全局胜率 P_opt 堆叠图。"""
    fig, (ax1, ax2) = plt.subplots(
        1, 2, figsize=(11.4, 4.8),
        gridspec_kw={"width_ratios": [1.0, 1.1], "wspace": 0.25}
    )

    stage_order = ["T0(4h全周期)", "S1(突破前)", "S2(高浓度)", "S3(中浓度)", "S4(低浓度)"]
    x = np.arange(len(stage_order))
    bar_w = 0.56

    ind_order = ["CCP", "TSC", "CNI", "ICP", "INP"]
    ind_colors = {
        "CCP": "#1F4E79",
        "TSC": "#2E8B57",
        "CNI": "#E69F00",
        "ICP": "#D55E00",
        "INP": "#7570B3",
    }
    bottom = np.zeros(len(stage_order))
    for ind in ind_order:
        vals = np.array([weights_df.loc[ind, s] * 100.0 if ind in weights_df.index else 0.0 for s in stage_order])
        ax1.bar(x, vals, width=bar_w, bottom=bottom, color=ind_colors[ind],
                edgecolor="white", linewidth=0.7, label=ind)
        for xi, (v, b) in enumerate(zip(vals, bottom)):
            if v >= 9.0:
                ax1.text(xi, b + v / 2.0, f"{v:.1f}%", ha="center", va="center",
                         color="white", fontsize=8.0, fontweight="bold")
        bottom += vals

    ax1.set_xticks(x)
    ax1.set_xticklabels([STAGE_SHORT[s] for s in stage_order], fontsize=8.6)
    ax1.set_ylim(0, 114)
    ax1.set_yticks([0, 20, 40, 60, 80, 100])
    ax1.set_ylabel("改进 CRITIC 客观权重 (%)", fontsize=9.5)
    ax1.set_title("(a) 各阶段改进 CRITIC 客观权重分布", fontsize=10.5, fontweight="bold", pad=10)
    ax1.spines["top"].set_visible(False)
    ax1.spines["right"].set_visible(False)
    ax1.grid(axis="y", linestyle=":", alpha=0.45)
    ax1.legend(loc="upper center", bbox_to_anchor=(0.5, 1.01), ncol=5,
               fontsize=8.0, frameon=False, handlelength=1.1, columnspacing=0.9)

    mode_order = ["LD-100", "CF", "CP", "LD-120", "Sin-120", "LD-80", "Sin-80", "Sin-100"]
    mode_colors = {
        "LD-100":  "#08519C",
        "CF":      "#31A354",
        "CP":      "#E6550D",
        "LD-120":  "#756BB1",
        "Sin-120": "#17BECF",
        "LD-80":   "#FD8D3C",
        "Sin-80":  "#BDBDBD",
        "Sin-100": "#969696",
    }
    bottom_mc = np.zeros(len(stage_order))
    for mode in mode_order:
        vals = np.array([winrate_df.loc[mode, s] for s in stage_order])
        ax2.bar(x, vals, width=bar_w, bottom=bottom_mc, color=mode_colors[mode],
                edgecolor="white", linewidth=0.7, label=mode)
        for xi, (v, b) in enumerate(zip(vals, bottom_mc)):
            if v >= 9.0:
                txt_col = "white" if mode in ("LD-100", "CF", "CP", "LD-120") else "#1A1A1A"
                ax2.text(xi, b + v / 2.0, f"{mode}\n{v:.1f}%", ha="center", va="center",
                         color=txt_col, fontsize=7.5, fontweight="bold", linespacing=1.08)
        bottom_mc += vals

    ax2.set_xticks(x)
    ax2.set_xticklabels([STAGE_SHORT[s] for s in stage_order], fontsize=8.6)
    ax2.set_ylim(0, 118)
    ax2.set_yticks([0, 20, 40, 60, 80, 100])
    ax2.set_ylabel("蒙特卡洛全局最优胜率 $P_{\\mathrm{opt}}$ (%)", fontsize=9.5)
    ax2.set_title("(b) 20,000 次蒙特卡洛权重扰动全局胜率", fontsize=10.5, fontweight="bold", pad=10)
    ax2.spines["top"].set_visible(False)
    ax2.spines["right"].set_visible(False)
    ax2.grid(axis="y", linestyle=":", alpha=0.45)
    ax2.legend(loc="upper center", bbox_to_anchor=(0.5, 1.02), ncol=4,
               fontsize=7.6, frameon=False, handlelength=1.1, columnspacing=0.8)

    fig.subplots_adjust(left=0.07, right=0.98, top=0.88, bottom=0.14)
    for ext in ("png", "svg"):
        fig.savefig(out_dir / f"fig4_16_weights_mc_winrate.{ext}", dpi=300, bbox_inches="tight")
    return fig


# =============================================================================
# 4. 主执行流程
# =============================================================================
def main():
    parser = argparse.ArgumentParser(description="E-CRITIC-TOPSIS 定量评价与可视化脚本")
    parser.add_argument("--no-show", action="store_true", help="仅保存 PNG/SVG 文件，不弹窗显示图形")
    args, _ = parser.parse_known_args()

    out_dir = Path(__file__).resolve().parent
    zh_font = configure_matplotlib_fonts()
    print(f"Matplotlib Chinese font selected: {zh_font}")

    # 1) 数据驱动经济亏损尺度 G0
    all_neg_gpr = np.concatenate([df.loc[df["GPR"] < 0, "GPR"].values for df in STAGES.values()])
    G0 = float(np.mean(np.abs(all_neg_gpr)))
    print(f"\n[1] 数据驱动经济亏损尺度 G0 = mean(|GPR<0|) = {G0:.4f} 元/mL (n={len(all_neg_gpr)})")
    print(f"    盈亏平衡点 GPR = 0 <=> INP = 0.000686 / 0.0002 = {0.000686 / 0.0002:.2f} mL N2/mL CH4")

    # 2) 多重共线性诊断
    print("\n[2] 各阶段指标多重共线性诊断 (|r| >= 0.75):")
    for name, df in STAGES.items():
        cols = [c for c in df.columns if c != "GPR"]
        corr = df[cols].corr()
        pairs = []
        for i in range(len(cols)):
            for j in range(i + 1, len(cols)):
                r = corr.iloc[i, j]
                if abs(r) >= 0.75:
                    pairs.append(f"{cols[i]}-{cols[j]} (r={r:+.3f})")
        print(f"  {name}: {', '.join(pairs) if pairs else '无强共线对'}")

    # 3) 计算各阶段权重、TOPSIS 贴近度、E_{i,s} 与蒙特卡洛胜率
    weights_df = pd.DataFrame(0.0, index=["CCP", "TSC", "CNI", "ICP", "INP"], columns=list(STAGES.keys()))
    C_matrix = pd.DataFrame(index=MODES, columns=list(STAGES.keys()), dtype=float)
    E_matrix = pd.DataFrame(index=MODES, columns=list(STAGES.keys()), dtype=float)
    winrate_df = pd.DataFrame(index=MODES, columns=list(STAGES.keys()), dtype=float)
    phi_dict = {}

    for name, df in STAGES.items():
        cols = [c for c in df.columns if c != "GPR"]
        Z = df[cols]
        w = improved_critic_weights(Z)
        for k, v in w.items():
            weights_df.loc[k, name] = v
        C = topsis_scores(Z, w)
        phi = economic_factor(df["GPR"], G0)
        phi_dict[name] = phi
        C_matrix[name] = C
        E_matrix[name] = C * phi
        winrate_df[name] = monte_carlo_winrate(Z, n_samples=20000, seed=42)

    # 4) 两层客观分级：在盈利区 (GPR > 0) 与亏损区 (GPR <= 0) 内运行 Fisher-Jenks 自然断点
    profit_E = np.concatenate([
        E_matrix.loc[df["GPR"] > 0, name].values for name, df in STAGES.items()
    ])
    loss_E = np.concatenate([
        E_matrix.loc[df["GPR"] <= 0, name].values for name, df in STAGES.items()
    ])
    fj_profit = fisher_jenks_1d(profit_E, k=3)
    fj_loss = fisher_jenks_1d(loss_E, k=2)
    t_profit_low, t_profit_high = fj_profit["cutoffs"]
    t_loss = fj_loss["cutoffs"][0]

    print("\n[3] Fisher-Jenks 最优自然断点客观分级结果:")
    print(f"  盈利区 (GPR > 0, n={len(profit_E)}, k=3): "
          f"cutoffs = [{t_profit_low:.4f}, {t_profit_high:.4f}], "
          f"SDCM = {fj_profit['SDCM']:.6f}, SDAM = {fj_profit['SDAM']:.6f}, GVF = {fj_profit['GVF']:.4f}")
    print(f"  亏损区 (GPR <= 0, n={len(loss_E)}, k=2): "
          f"cutoff  = [{t_loss:.4f}], "
          f"SDCM = {fj_loss['SDCM']:.6f}, SDAM = {fj_loss['SDAM']:.6f}, GVF = {fj_loss['GVF']:.4f}")

    # 应用客观分级
    grade_matrix = pd.DataFrame(index=MODES, columns=list(STAGES.keys()), dtype=str)
    for name, df in STAGES.items():
        grade_matrix[name] = [
            grade_E(E_matrix.loc[m, name], df.loc[m, "GPR"], t_profit_high, t_profit_low, t_loss)
            for m in MODES
        ]

    # 统计全矩阵各等级样本数
    all_grades = grade_matrix.values.ravel()
    grade_counts = {g: int((all_grades == g).sum()) for g in ["Ⅰ级", "Ⅱ级", "Ⅲ级", "Ⅳ级", "Ⅴ级"]}
    print(f"  全矩阵 40 组工况分级频数: {grade_counts}")

    # 5) 输出分阶段明细与 Spearman 检验
    print("\n[4] 跨阶段 E-CRITIC-TOPSIS 评价结果、Spearman 检验与蒙特卡洛胜率:")
    for name, df in STAGES.items():
        w_list = ORIG_W_T0 if name.startswith("T0") else ORIG_W_S
        orig_mean = pd.DataFrame({i: sum(df[k] * v for k, v in wl.items()) for i, wl in enumerate(w_list)}).mean(axis=1)
        rho, pval = spearmanr(C_matrix[name], orig_mean)
        print(f"\n  >>> {name} | Spearman rho = {rho:.4f} (p = {pval:.4f})")
        tbl = pd.DataFrame({
            "C_TOPSIS": C_matrix[name],
            "GPR": df["GPR"],
            "Phi": phi_dict[name],
            "E_Score": E_matrix[name],
            "Grade": grade_matrix[name],
            "MC_Win%": winrate_df[name],
        }).sort_values("C_TOPSIS", ascending=False)
        print(tbl.round(4).to_string())

    print("\n[5] 阶段均值 E_bar_s:")
    print(E_matrix.mean(axis=0).round(4).to_string())

    # 6) 生成并展示 2 张出版级学术图
    fig1 = plot_fig4_15(E_matrix, grade_matrix, t_profit_high, t_profit_low, t_loss, out_dir)
    fig2 = plot_fig4_16(weights_df, winrate_df, out_dir)
    print(f"\n[6] 学术图已保存至: {out_dir}")
    print("    - fig4_15_e_score_heatmap.png / .svg")
    print("    - fig4_16_weights_mc_winrate.png / .svg")

    backend = matplotlib.get_backend().lower()
    if (not args.no_show) and ("agg" not in backend):
        plt.show()
    else:
        plt.close(fig1)
        plt.close(fig2)


if __name__ == "__main__":
    main()
