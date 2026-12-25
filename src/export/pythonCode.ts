import { sheetToCsv } from '../data/csv'
import { templateById } from '../data/templates'
import type { FigureStyle, PaperStage, Sheet, TemplateId } from '../types'

function header(style: FigureStyle): string {
  return `#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""薛海腾绘图室导出的 Matplotlib / SciencePlots 复现代码。"""
import matplotlib.pyplot as plt

plt.rcParams.update({
    "font.family": ${JSON.stringify(style.preset === 'ieee' || style.preset === 'cncore' ? 'serif' : 'sans-serif')},
    "font.size": ${style.fontSize},
    "axes.linewidth": 0.9,
    "xtick.direction": ${JSON.stringify(style.tickDirection)},
    "ytick.direction": ${JSON.stringify(style.tickDirection)},
    "axes.unicode_minus": False,
    "figure.dpi": 300,
    "savefig.dpi": 300,
})
`
}

export function buildPythonCode(
  templateId: TemplateId,
  sheet: Sheet,
  style: FigureStyle,
  stages: PaperStage[],
): string {
  const meta = templateById(templateId)
  if (templateId === 'e-critic-heatmap' || templateId === 'critic-mc-weights') {
    const stageBlocks = stages
      .map((stage) => {
        const rows = stage.modes
          .map((mode, index) => {
            const values = stage.indicators
              .map((name, col) => `"${name}": ${stage.values[index][col]}`)
              .join(', ')
            return `    "${mode}": {${values}, "GPR": ${stage.gpr[index]}},`
          })
          .join('\n')
        return `${stage.id} = {\n${rows}\n}`
      })
      .join('\n\n')
    return `${header(style)}
# 论文同款模板请优先下载完整计算脚本 e_critic_topsis_eval.py
# 下方为当前工作台中的标准化数据快照，便于核对。
${stageBlocks}

print("请运行完整脚本 e_critic_topsis_eval.py 以复现图 4.15 / 图 4.16。")
print("当前样式：${style.preset}，画布 ${style.widthCm} cm × ${style.heightCm} cm")
`
  }

  const csv = sheetToCsv(sheet).replace(/\r/g, '')
  return `${header(style)}
import io
import pandas as pd

DATA = """${csv}"""
df = pd.read_csv(io.StringIO(DATA))

fig, ax = plt.subplots(figsize=(${(style.widthCm / 2.54).toFixed(2)}, ${(style.heightCm / 2.54).toFixed(2)}))
ax.set_title(${JSON.stringify(style.title || meta.name)})
ax.set_xlabel(${JSON.stringify(style.xlabel)})
ax.set_ylabel(${JSON.stringify(style.ylabel)})
${style.showGrid ? 'ax.grid(True, linestyle=":", alpha=0.45)' : 'ax.grid(False)'}

# 模板：${meta.name}
# 请按列名绘制。以下给出与当前模板对应的最小可运行示例。
${plotBody(templateId)}

fig.tight_layout()
fig.savefig("${templateId}.png", dpi=300, bbox_inches="tight")
fig.savefig("${templateId}.svg", bbox_inches="tight")
plt.show()
`
}

function plotBody(templateId: TemplateId): string {
  switch (templateId) {
    case 'grouped-bar-error':
      return `import numpy as np
x = np.arange(len(df))
w = 0.36
ax.bar(x - w/2, df.iloc[:, 1], w, yerr=df.iloc[:, 2], capsize=3, label=df.columns[1])
ax.bar(x + w/2, df.iloc[:, 3], w, yerr=df.iloc[:, 4], capsize=3, label=df.columns[3])
for i, mark in enumerate(df.iloc[:, 5]):
    top = max(df.iloc[i, 1] + df.iloc[i, 2], df.iloc[i, 3] + df.iloc[i, 4])
    ax.text(i, top + 0.8, str(mark), ha="center")
ax.set_xticks(x, df.iloc[:, 0])
ax.legend(frameon=False)`
    case 'multi-line-ci':
      return `for i in range(1, df.shape[1], 3):
    name = df.columns[i]
    ax.plot(df.iloc[:, 0], df.iloc[:, i], marker="o", label=name)
    ax.fill_between(df.iloc[:, 0], df.iloc[:, i+1], df.iloc[:, i+2], alpha=0.16)
ax.legend(frameon=False)`
    case 'dual-axis':
      return `ax2 = ax.twinx()
ax.plot(df.iloc[:, 0], df.iloc[:, 1], color="#1F4E79", label=df.columns[1])
ax2.plot(df.iloc[:, 0], df.iloc[:, 2], color="#D55E00", linestyle="--", label=df.columns[2])
ax.set_ylabel(df.columns[1]); ax2.set_ylabel(df.columns[2])`
    case 'box-scatter':
      return `import numpy as np
groups = [g[df.columns[1]].to_numpy() for _, g in df.groupby(df.columns[0], sort=False)]
labels = list(dict.fromkeys(df.iloc[:, 0]))
ax.boxplot(groups, tick_labels=labels, showmeans=True)
for i, values in enumerate(groups, start=1):
    ax.scatter(np.full_like(values, i, dtype=float), values, s=16, alpha=0.7)`
    case 'kde-hist':
      return `from scipy.stats import gaussian_kde
import numpy as np
for name, group in df.groupby(df.columns[0], sort=False):
    values = group.iloc[:, 1].to_numpy()
    ax.hist(values, bins=10, density=True, alpha=0.28, label=f"{name} 直方图")
    grid = np.linspace(values.min(), values.max(), 120)
    ax.plot(grid, gaussian_kde(values)(grid), label=f"{name} 核密度")
ax.legend(frameon=False)`
    case 'corr-heatmap':
      return `mat = df.set_index(df.columns[0])
im = ax.imshow(mat, cmap="RdBu_r", vmin=-1, vmax=1)
for i in range(mat.shape[0]):
    for j in range(mat.shape[1]):
        ax.text(j, i, f"{mat.iloc[i, j]:.2f}", ha="center", va="center")
ax.set_xticks(range(mat.shape[1]), mat.columns, rotation=30)
ax.set_yticks(range(mat.shape[0]), mat.index)
fig.colorbar(im, ax=ax, fraction=0.046)`
    case 'bubble-regression':
      return `import numpy as np
x, y, s = df.iloc[:, 1], df.iloc[:, 2], df.iloc[:, 3]
ax.scatter(x, y, s=s * 18, alpha=0.75)
coef = np.polyfit(x, y, 1)
xx = np.linspace(x.min(), x.max(), 50)
ax.plot(xx, np.polyval(coef, xx))
r2 = np.corrcoef(x, y)[0, 1] ** 2
ax.text(0.98, 0.05, f"R² = {r2:.3f}", transform=ax.transAxes, ha="right")`
    case 'radar':
      return `import numpy as np
labels = df.iloc[:, 0].tolist()
angles = np.linspace(0, 2*np.pi, len(labels), endpoint=False).tolist()
angles += angles[:1]
ax = plt.subplot(111, polar=True)
for col in df.columns[1:]:
    values = df[col].tolist(); values += values[:1]
    ax.plot(angles, values, label=col)
    ax.fill(angles, values, alpha=0.08)
ax.set_xticks(angles[:-1], labels)
ax.legend(frameon=False, loc="upper right")`
    case 'sankey':
      return `# Matplotlib 无原生桑基图，这里用流量表打印，并可用第三方库重绘。
print(df.to_string(index=False))
ax.axis("off")
ax.table(cellText=df.values, colLabels=df.columns, loc="center")`
    case 'surface-3d':
      return `import numpy as np
from mpl_toolkits.mplot3d import Axes3D  # noqa: F401
ax = fig.add_subplot(111, projection="3d")
xs = [float("".join(ch for ch in c if ch.isdigit() or ch == ".")) for c in df.columns[1:]]
ys = df.iloc[:, 0].astype(float).to_numpy()
X, Y = np.meshgrid(xs, ys)
Z = df.iloc[:, 1:].astype(float).to_numpy()
ax.plot_surface(X, Y, Z, cmap="viridis")
ax.set_zlabel("响应值")`
    default:
      return 'print(df.head())'
  }
}

export function paperStagesToCsv(stages: PaperStage[]): string {
  const lines = ['阶段,模式,指标,数值,GPR']
  stages.forEach((stage) => {
    stage.modes.forEach((mode, row) => {
      stage.indicators.forEach((indicator, col) => {
        lines.push(`${stage.label},${mode},${indicator},${stage.values[row][col]},${stage.gpr[row]}`)
      })
    })
  })
  return lines.join('\n')
}
