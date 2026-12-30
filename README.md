# 薛海腾绘图室

面向学术论文与工程评价的在线科研绘图工作台。界面全中文。绘图与计算在浏览器端完成；账号、默认字体和已保存作品存放在服务器数据库中。

## 功能清单

- 模板中心、绘图工作台、科研配色实验室、技术规范与 Python 导出
- 50 个可交互模板，覆盖论文同款、比较趋势、分布统计、矩阵关联、评价流向、三维响应面、科研组合图与高级多视图图表
- 内置第 4.4 节 E-CRITIC-TOPSIS 真实标准化数据
- 前端实时计算改进 CRITIC、TOPSIS、经济约束因子、Fisher-Jenks 自然断点、GVF 与蒙特卡洛胜率
- 可编辑表格：改数、增删行列、粘贴 Excel 的 CSV/TSV、上传 CSV/XLSX、下载示例 CSV
- Nature / Science / IEEE / 中文核心排版预设，以及 Nature、Science、Lancet、BMJ、Viridis、YlGnBu、灰度配色
- 导出 PNG（300 / 600 dpi）、SVG，并生成 Matplotlib 复现代码
- 论文同款模板可下载完整计算脚本 `e_critic_topsis_eval.py`
- 服务器保存账号、默认字体、最近项目与自定义配色；主题偏好仍留在当前浏览器

## 本地开发

```bash
npm install
npm run dev
```

开发服务默认地址：`http://127.0.0.1:5173`

## 构建与类型检查

```bash
npm run build
npm run verify:engine
```

`npm run build` 会先执行 TypeScript 项目检查，再由 Vite 产出静态文件到 `dist/`。

## 预览生产构建

```bash
npm run preview
```

## 部署说明

前端构建产物位于 `dist/`。账号接口位于 `api/`，发布时使用 Postgres（`cursor-app.json`）。本地开发由 Vite 提供同一套接口，数据写在 `.pglite/`。

### GitHub Pages

1. 将仓库同步到 GitHub。
2. 执行 `npm run build`。
3. 将 `dist/` 发布到 `gh-pages` 分支，或在 Pages 设置中选择 GitHub Actions。
4. 若使用项目站点路径，保持 `vite.config.ts` 中的 `base: './'`。`public/404.html` 用于把未知路径送回单页应用。

### Vercel

1. 导入仓库。
2. Framework Preset 选择 Vite。
3. Build Command：`npm run build`
4. Output Directory：`dist`

### 其他静态托管

任意能托管静态文件的服务均可。将 `dist/` 作为站点根目录即可。

## 开源技术致谢

- [SciencePlots](https://github.com/garrettj403/SciencePlots)：期刊排版与配色规范参考
- [Apache ECharts](https://echarts.apache.org/)：二维科研图交互与导出
- [Plotly.js](https://plotly.com/javascript/)：三维响应曲面交互
- sci-figure-gallery：科研图表分类体系参考
- React、Vite、TypeScript、Tailwind CSS、Papa Parse、SheetJS

## 论文数据说明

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


## 科研进阶图库：50 种模板

新增十种图表。所有默认数据均为演示数据；Sobol 区间、曲面与实验测点必须由用户输入，不自动进行反演或敏感性计算。PCA 采用共同完整样本标准化与对称 Jacobi 特征分解；载荷箭头统一缩放。三元图只表达组成。断轴仅针对明显空档，矢量场采用网格色块、不做插值或流线积分。散点矩阵限制前四个变量。新 Plotly 图提供 HTML 复现脚本，PNG/SVG 需 Kaleido，WebGL 的 SVG 包含栅格图层。

- 散点矩阵 + 对角直方图：最多四个数值变量，非对角配对散点，对角频数直方图。 数据列：压力 | 温度 | 响应
- 三元组成图 + 等比例网格：三组分非负组成按总量归一化，重心坐标映射；不推断相边界。 数据列：CH4 | N2 | 其他
- 三维瀑布光谱曲线：按输入阶段顺序排列多条三维曲线；X 为实际数值。 数据列：阶段 | 波数 | 强度
- 二维等高线 + 实验测点：输入规则网格的模型值及可选实验值，叠加实验点；无自动拟合。 数据列：X | Y | 模型值 | 实验值
- 3D 模型曲面 + 实验散点：用已计算的规则网格曲面与真实实验值对照；不自动拟合。 数据列：X | Y | 模型值 | 实验值
- PCA 主成分双标图：共同完整样本的标准化 PCA，得分与经统一缩放的相关载荷箭头；显示解释方差。 数据列：样本 | 压力 | 温度 | 响应
- 三角相关性矩阵：色块 + 气泡：完整样本 Pearson 相关，上三角圆面积编码 |r|，下三角颜色编码正负与强度。 数据列：压力 | 温度 | 响应
- Sobol 一阶 / 总效应 + 区间：导入独立计算的 S1/ST 与各自区间；不从普通表格推断敏感性。 数据列：参数 | S1 | S1下限 | S1上限 | ST | ST下限 | ST上限
- 矢量场 + 标量云图：规则网格标量色块与矢量箭头；箭头统一缩放保留相对长度，不做流线积分。 数据列：X | Y | U | V | 标量
- 断轴柱状图（双区间）：只在正数数据出现明显中间空档时断轴，两个区间标明真实刻度及省略范围。 数据列：工况 | 值

公开设计参考：[Plotly.js](https://github.com/plotly/plotly.js)、[ECharts](https://github.com/apache/echarts)、[scikit-learn PCA](https://scikit-learn.org/stable/modules/generated/sklearn.decomposition.PCA.html)、[SALib](https://github.com/SALib/SALib)。独立实现，不复制示例源码。
