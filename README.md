# 薛海腾绘图室

面向学术论文与工程评价的在线科研绘图工作台。界面全中文，全部计算与绘图在浏览器端完成，无需后端或 API 密钥。

Xue Haiteng Plot Studio is a browser-only scientific plotting workspace for academic papers and engineering evaluation. No backend or API key is required.

## 功能清单 / Features

- 模板中心、绘图工作台、科研配色实验室、技术规范与 Python 导出
- 12 个可交互模板，均可改数据、重绘并导出
- 内置第 4.4 节 E-CRITIC-TOPSIS 真实标准化数据
- 前端实时计算改进 CRITIC、TOPSIS、经济约束因子、Fisher-Jenks 自然断点、GVF 与蒙特卡洛胜率
- 可编辑表格：改数、增删行列、粘贴 Excel 的 CSV/TSV、上传 CSV/XLSX、下载示例 CSV
- Nature / Science / IEEE / 中文核心排版预设，以及 Nature、Science、Lancet、BMJ、Viridis、YlGnBu、灰度配色
- 导出 PNG（300 / 600 dpi）、SVG，并生成 Matplotlib 复现代码
- 论文同款模板可下载完整计算脚本 `e_critic_topsis_eval.py`
- `localStorage` 保存最近项目与自定义配色

## 科研绘图模板 / Templates

1. E-CRITIC-TOPSIS 综合评价双联图（图 4.15，含 Fisher-Jenks 分级）
2. 客观权重与蒙特卡洛胜率双联图（图 4.16）
3. 带误差棒分组柱状图
4. 多序列学术折线图
5. 双 Y 轴衰减 / 响应曲线
6. 箱线图 + 散点叠加
7. 核密度 / 直方图分布对比
8. Pearson 相关性热力图
9. 气泡散点回归图
10. 多维指标综合雷达图
11. 桑基图
12. 3D 响应曲面图

## 本地运行 / Local run

```bash
npm install
npm run dev
```

开发服务默认地址：`http://127.0.0.1:5173`

## 构建与类型检查 / Build

```bash
npm run build
npm run verify:engine
npm run preview
```

`npm run build` 会先执行 TypeScript 项目检查，再由 Vite 产出静态文件到 `dist/`。

## 部署说明 / Deploy

本项目是纯静态站点，构建产物位于 `dist/`。

### GitHub Pages

1. 执行 `npm run build`。
2. 将 `dist/` 发布到 `gh-pages` 分支，或在 Pages 设置中选择 GitHub Actions。
3. 保持 `vite.config.ts` 中的 `base: './'`。`public/404.html` 用于把未知路径送回单页应用。

### Vercel

1. 导入仓库。
2. Framework Preset 选择 Vite。
3. Build Command：`npm run build`
4. Output Directory：`dist`

## 开源技术致谢 / Credits

- [SciencePlots](https://github.com/garrettj403/SciencePlots)：期刊排版与配色规范参考
- [Apache ECharts](https://echarts.apache.org/)：二维科研图交互与导出
- [Plotly.js](https://plotly.com/javascript/)：三维响应曲面交互
- sci-figure-gallery：科研图表分类体系参考
- React、Vite、TypeScript、Tailwind CSS、Papa Parse、SheetJS

## 论文数据说明 / Paper data

`public/e_critic_topsis_eval.py` 保存了第 4.4 节评价脚本与 T0/S1/S2/S3/S4 五阶段、8 种注气模式的标准化实验数据。工作台默认图 4.16 使用该脚本 20,000 次蒙特卡洛的预设胜率；修改表格后可在前端重新抽样。


## 新增科研组合图（6 种）

以下均为演示数据，不代表真实实验。通过绘图类型菜单选择，修改表格或导入对应列结构后实时绘制；支持已有 ECharts 导出路径。非负堆叠/贡献数据中的负值视为缺失；完整合计仅在全部组分有效时计算。

- **柱状图 + 折线双 Y 轴**：不同单位的柱状量与连续响应折线；左轴柱、右轴线。 列结构：阶段 | 累计产量 (mL) | CH4浓度 (%)。
- **堆叠柱状图 + 合计折线**：多组分非负值堆叠，叠加各类别的完整合计曲线。 列结构：阶段 | CH4 | N2。
- **多组分堆叠面积图**：展示同单位非负组分随实际数值时间的占比及总量演变。 列结构：时间 (min) | CH4 | N2。
- **实验散点 + 模型拟合曲线**：导入真实时间、观测与计算值，散点和预测折线叠加；不自动拟合。 列结构：时间 (min) | 实验恢复率 | 模型恢复率。
- **预测–实测散点 + 1:1 参考线**：同尺度的预测与实测对比，自动生成 1:1 基准线。 列结构：实测值 | 预测值。
- **Pareto 排序柱 + 累计百分比折线**：按非负贡献降序排列，右轴累计百分比及 80% 参考线。 列结构：因素 | 贡献量。

设计参考（独立实现，未复制第三方示例源码）：[Apache ECharts examples](https://github.com/apache/echarts-examples)、[Vega-Lite layering](https://vega.github.io/vega-lite/docs/layer.html)、[Plotly.js subplots](https://plotly.com/javascript/subplots/)。1:1 图使用相同数值范围，当前未锁定画布的物理纵横比例。


## 高级图表扩展（20 种；总计 40 种）

全部示例为演示数据。高级图表使用共享的坐标几何模型生成浏览器图及 Matplotlib 数据快照；支持用户在数据表中修改输入后重新生成。Python 导出固化当前变换结果（例如 KDE、聚类、残差），不是独立重新计算这些统计变换的脚本。多面板默认固定布局，暂不支持自由拖动子图或任意缩放窗口；高级自定义多边形不提供普通柱状图全部逐图元编辑能力。图例/轴标签的个别样式可能与 Matplotlib 不完全一致。

- **雨云图：半小提琴 + 箱线 + 散点**：每组独立 KDE 半小提琴、四分位箱、全范围须和确定性抖动点。 列：组别 | 观测值。
- **联合分布：散点 + 双边缘直方图**：完整配对值散点与上下/右侧边缘频数，统一对应变量范围。 列：X | Y。
- **拟合曲线 + 残差子图**：上图实测与输入模型值，下图实测减预测；共享数值时间范围。 列：时间 (min) | 实测 | 预测。
- **主图 + 局部放大插图**：主图保留完整时间范围，插图自动放大最早三分之一的 X 范围。 列：时间 (min) | 响应 A | 响应 B。
- **山脊密度组合图**：各组高斯 KDE 按组内峰值归一化后纵向错开，展示分布形状。 列：组别 | 观测值。
- **热力图 + 行层次聚类树**：对完整数值行执行欧氏距离平均连接聚类，列保持输入顺序。 列：样本 | A | B | C | D。
- **Taylor 泰勒综合评价图**：共同完整样本的样本标准差、相关系数与中心化 RMSE 参考弧；允许负相关。 列：实测 | 模型 A | 模型 B。
- **3D 响应曲面 + 二维等高线**：同一响应矩阵左右显示交互曲面及二维等高线。 列：时间 (min) | 0.4 | 0.6 | 0.8 | 1.0。
- **森林图：点估计 + 区间**：输入估计值及上下限，显示区间和零参考线；不推算置信区间。 列：指标 | 估计 | 下限 | 上限。
- **Bland–Altman 一致性图**：配对均值与差值，显示均差及均差 ± 1.96 样本标准差。 列：方法 A | 方法 B。
- **经验累积分布 ECDF**：按组计算右连续经验分布阶梯线，不假定概率分布。 列：组别 | 观测值。
- **正态 Q–Q 图 + 参考线**：正态理论分位与样本分位，使用样本均值、标准差生成参考线。 列：组别 | 观测值。
- **瀑布增减贡献图**：依输入顺序从零累计，正负贡献用不同色块并显示累计线。 列：阶段 | 增减量。
- **哑铃图：配对比较**：每类别两组测量点及连线，突出变化幅度。 列：类别 | 前 | 后。
- **坡度图：前后变化**：两个阶段间每类别独立连线，显示方向与幅度。 列：类别 | 前 | 后。
- **棒棒糖图：线段 + 数值点**：从零至各类别数值的线段和端点，支持负值。 列：类别 | 值。
- **序列控制图 + 3σ 参考线**：样本均值及 ±3 样本标准差描述界限，不代替正式控制图估计。 列：序号 | 观测值。
- **原始序列 + 三点移动平均**：按有效 X 排序，连续三个有效观测的后向移动平均。 列：时间 | 观测值。
- **阶梯输入 + 响应曲线**：共同量纲下输入用右连续阶梯，响应以折线表示。 列：时间 | 输入 | 响应。
- **百分比堆叠柱 + 100% 参考线**：对各行全部有效非负分量按行总量归一化，缺失或零总量不绘制。 列：阶段 | A | B | C。

公开参考（独立实现）：[RainCloudPlots](https://github.com/RainCloudPlots/RainCloudPlots)、[Vega-Lite multi-view](https://vega.github.io/vega-lite/docs/composition.html)、[Marginal Histograms](https://vega.github.io/vega-lite/examples/concat_marginal_histograms.html)、[Matplotlib violin](https://matplotlib.org/stable/gallery/statistics/boxplot_vs_violin.html)。
