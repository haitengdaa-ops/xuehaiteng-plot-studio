# Stage 1：颗粒煤微纳双孔 N₂-ECBM 与 PI-MIONet / ST-PI-MIONet

本目录保存 Stage 1 的研究脚本。物理对象是**颗粒煤填充床**：粒间空隙 `V_inter` 中的自由气相流动，加上颗粒内微纳双孔扩散。Stage 1 **不包含**宏观通道渗透率演化；应力相关的动态渗透率留给 Stage 2。

## 物理范围

锁定空隙体积满足

`V_inter + V_a + V_dead = V_G = 253.32 mL`

初始 CH₄ 总库存

`M_∞ = 3316.28 mL = 2037.97 mL（吸附态） + 1278.31 mL（游离态）`

控制过程：

1. 粒间空隙中的一维轴向对流–弥散：二阶 TVD van Leer 通量、Perkins–Johnston 弥散 `α_L`、Chapman–Enskog 型二元扩散，以及由 `mix_viscosity` 给出的混合气黏度。
2. 颗粒内大/中孔与粒间气相的有限交换，速率 `k_a`，吸附平衡为热力学一致的双位点竞争 Langmuir。
3. 颗粒内微孔按 5 个等体积壳层做球对称 Fick 扩散，速率由 `D_m/R_m²` 给出；N₂ 相对 CH₄ 的微孔扩散比为 `r_N2`。
4. 出口死体积 `V_dead` 按摩尔守恒与床层末端耦合，累计采出 CH₄ 相对 `M_∞` 定义 `R(t)`。

两条机理轨道共用同一套方程，差别只在注入流量：

- **Track A**：严格闭式原入流，`η_flow = 1.0`。
- **Track B1**：全局流量亏空核销，`η_flow = 0.5800`。该系数只在 `constant + cp` 上联合标定，不对单个工况再调参。已验证的 8 工况 CH₄ 质量守恒相对误差不超过 `7.2×10⁻¹⁴`。

神经算子在合成轨迹上训练，预测出口 `CH₄%`、`R(t)`，以及二维场 `y_CH4(x/L, t)` 与微孔残余吸附率 `q̄_m / q_40(x/L, t)`。硬约束包括 `t = 0` 时 `y_CH4 = 100%`、`R = 0`，以及场值落在物理区间内。

## 零泄漏协议

训练集和验证集全部由 v3 BDF 机理求解器生成，生成脚本不读取 8 组真实实验表。

- 1D PI-MIONet：180 条训练轨迹 + 30 条验证轨迹。
- 2D ST-PI-MIONet：160 条训练轨迹 + 24 条验证轨迹。

8 组真实实验（`constant`、`cp`、`sin120`、`sin100`、`sin80`、`ld120`、`ld100`、`ld80`）只在训练结束后做**零样本**测试。1D 指标在 1 Hz、18,001 个时刻上计算；2D 指标在 `101×40` 网格上计算。基准 JSON 只保存了 `constant`、`cp`、`sin120`、`ld120` 的云图场，其余 4 个工况保留 2D 指标、不保存场。

## 已验证零样本指标

下列数字来自 `benchmark_results.json` 与 `st_benchmark_results.json`。界面 KPI 按约定四舍五入显示；逐工况表保留原始精度。

### 1D PI-MIONet（8 工况平均）

| 对比 | R²(CH₄%) | R²(R) | CH₄ RMSE |
| --- | ---: | ---: | ---: |
| v3 BDF vs 实验 | 0.9942119344440874 | 0.9218546120001038 | — |
| PI-MIONet vs v3 BDF | 0.9950909386011157 | 0.9944697094508204 | 1.4533906671906185 pp |
| PI-MIONet vs 实验 | 0.9909567883240833 | 0.9149335122566469 | 2.2310644374503283 pp |

计时：机理 BDF 单工况平均 2.3669104928744673 s；算子 241 点网格平均 6.816696737473649 ms，单工况加速比 347.2225014592146。100 工况批量 10.98165860021254 ms，即 0.1098165860021254 ms/case，相对 100 次单工况 BDF 的加速比为 21553.30609921399。PI-MIONet 参数量 379,876，检查点约 1.5 MB。

### 2D ST-PI-MIONet（8 工况平均，`101×40`）

| 场 | R² | RMSE |
| --- | ---: | ---: |
| 气相 `y_CH4` | 0.9987237657421444 | 0.89864525562519 pp |
| 微孔 `q̄_m / q_40` | 0.9985071588691048 | 0.75499878670709 pp |

机理 BDF 平均 2.1850576802480646 s，二维全场推理平均 2.969920816637265 ms，加速比 735.7292719750445。参数量 351,106。

## 复现命令

脚本仍保留原始工作区路径，运行前需要同一目录中的 `core_bidisperse_v3.py`、`core_bidisperse_fv.py`、`core_bidisperse_v2.py` 和 `results_v3_all8.json`。这些机理依赖没有包含在本次 Stage 1 脚本包中。

```bash
cd models/granular-coal-pi-mionet
python generate_dataset.py
python train_and_eval.py
python plot_results.py
python generate_st_dataset.py
python train_st_and_eval.py
python plot_st_clouds.py
```

`train_and_eval.py` 写出 1D 零样本结果，`train_st_and_eval.py` 写出 2D 零样本结果。前端展示使用由这两份已验证 JSON 生成的 `src/data/piMionetBenchmark.json`：1D 曲线为每 30 s 的绘图抽样，R² 仍是 1 Hz 全序列指标；二维云图把已保存的 `101×40` 场按端点保留的方式抽成 `51×20`，表中的 R² 与 RMSE 仍对应完整 `101×40` 网格。


## 审查补充

当前仓库的“零样本”仅指神经网络未直接使用真实实验标签训练；B1 机理参数曾由 constant + cp 标定，不等同于整个流程零泄漏。新增 physics_audit.py 用于输出端完整时序积分差、边界与单调性诊断；不代表已重新训练或已验证全场 PDE。详见 ../../docs/MODEL_AUDIT.md。
