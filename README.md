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
