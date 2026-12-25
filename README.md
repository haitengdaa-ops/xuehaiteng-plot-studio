# 薛海腾绘图室

面向学术论文与工程评价的在线科研绘图工作台。界面全中文，全部计算与绘图在浏览器端完成，无需后端或 API 密钥。

## 功能清单

- 模板中心、绘图工作台、科研配色实验室、技术规范与 Python 导出
- 12 个可交互模板，覆盖论文同款、比较趋势、分布统计、矩阵关联、评价流向与三维响应面
- 内置第 4.4 节 E-CRITIC-TOPSIS 真实标准化数据
- 前端实时计算改进 CRITIC、TOPSIS、经济约束因子、Fisher-Jenks 自然断点、GVF 与蒙特卡洛胜率
- 可编辑表格：改数、增删行列、粘贴 Excel 的 CSV/TSV、上传 CSV/XLSX、下载示例 CSV
- Nature / Science / IEEE / 中文核心排版预设，以及 Nature、Science、Lancet、BMJ、Viridis、YlGnBu、灰度配色
- 导出 PNG（300 / 600 dpi）、SVG，并生成 Matplotlib 复现代码
- 论文同款模板可下载完整计算脚本 `e_critic_topsis_eval.py`
- `localStorage` 保存最近项目与自定义配色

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

本项目是纯静态站点，构建产物位于 `dist/`。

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
