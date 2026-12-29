import type { CategoryId, Sheet, TemplateId } from '../types'

export type TemplateMeta = {
  id: TemplateId
  name: string
  category: CategoryId
  categoryName: string
  summary: string
  paperFigure?: string
  engine: 'echarts' | 'plotly'
}

export const CATEGORIES: { id: CategoryId | 'all'; name: string }[] = [
  { id: 'all', name: '全部' },
  { id: 'paper', name: '论文同款' },
  { id: 'compare', name: '比较与趋势' },
  { id: 'distribution', name: '分布与统计' },
  { id: 'matrix', name: '矩阵与关联' },
  { id: 'evaluation', name: '评价、流向与三维' },
]

export const TEMPLATES: TemplateMeta[] = [
  { id: 'raincloud', name: "雨云图：半小提琴 + 箱线 + 散点", category: 'distribution', categoryName: '分布与统计', summary: "每组独立 KDE 半小提琴、四分位箱、全范围须和确定性抖动点。", engine: 'echarts' },
  { id: 'joint-marginal', name: "联合分布：散点 + 双边缘直方图", category: 'matrix', categoryName: '矩阵与关联', summary: "完整配对值散点与上下/右侧边缘频数，统一对应变量范围。", engine: 'echarts' },
  { id: 'model-residual', name: "拟合曲线 + 残差子图", category: 'compare', categoryName: '比较与趋势', summary: "上图实测与输入模型值，下图实测减预测；共享数值时间范围。", engine: 'echarts' },
  { id: 'inset-zoom', name: "主图 + 局部放大插图", category: 'compare', categoryName: '比较与趋势', summary: "主图保留完整时间范围，插图自动放大最早三分之一的 X 范围。", engine: 'echarts' },
  { id: 'ridge-density', name: "山脊密度组合图", category: 'distribution', categoryName: '分布与统计', summary: "各组高斯 KDE 按组内峰值归一化后纵向错开，展示分布形状。", engine: 'echarts' },
  { id: 'cluster-heatmap', name: "热力图 + 行层次聚类树", category: 'matrix', categoryName: '矩阵与关联', summary: "对完整数值行执行欧氏距离平均连接聚类，列保持输入顺序。", engine: 'echarts' },
  { id: 'taylor-diagram', name: "Taylor 泰勒综合评价图", category: 'evaluation', categoryName: '评价、流向与三维', summary: "共同完整样本的样本标准差、相关系数与中心化 RMSE 参考弧；允许负相关。", engine: 'echarts' },
  { id: 'surface-contour', name: "3D 响应曲面 + 二维等高线", category: 'evaluation', categoryName: '评价、流向与三维', summary: "同一响应矩阵左右显示交互曲面及二维等高线。", engine: 'plotly' },
  { id: 'forest-interval', name: "森林图：点估计 + 区间", category: 'compare', categoryName: '比较与趋势', summary: "输入估计值及上下限，显示区间和零参考线；不推算置信区间。", engine: 'echarts' },
  { id: 'bland-altman', name: "Bland–Altman 一致性图", category: 'matrix', categoryName: '矩阵与关联', summary: "配对均值与差值，显示均差及均差 ± 1.96 样本标准差。", engine: 'echarts' },
  { id: 'ecdf', name: "经验累积分布 ECDF", category: 'distribution', categoryName: '分布与统计', summary: "按组计算右连续经验分布阶梯线，不假定概率分布。", engine: 'echarts' },
  { id: 'qq-normal', name: "正态 Q–Q 图 + 参考线", category: 'distribution', categoryName: '分布与统计', summary: "正态理论分位与样本分位，使用样本均值、标准差生成参考线。", engine: 'echarts' },
  { id: 'waterfall-change', name: "瀑布增减贡献图", category: 'compare', categoryName: '比较与趋势', summary: "依输入顺序从零累计，正负贡献用不同色块并显示累计线。", engine: 'echarts' },
  { id: 'dumbbell', name: "哑铃图：配对比较", category: 'compare', categoryName: '比较与趋势', summary: "每类别两组测量点及连线，突出变化幅度。", engine: 'echarts' },
  { id: 'slope-graph', name: "坡度图：前后变化", category: 'compare', categoryName: '比较与趋势', summary: "两个阶段间每类别独立连线，显示方向与幅度。", engine: 'echarts' },
  { id: 'lollipop', name: "棒棒糖图：线段 + 数值点", category: 'compare', categoryName: '比较与趋势', summary: "从零至各类别数值的线段和端点，支持负值。", engine: 'echarts' },
  { id: 'control-chart', name: "序列控制图 + 3σ 参考线", category: 'compare', categoryName: '比较与趋势', summary: "样本均值及 ±3 样本标准差描述界限，不代替正式控制图估计。", engine: 'echarts' },
  { id: 'rolling-mean', name: "原始序列 + 三点移动平均", category: 'compare', categoryName: '比较与趋势', summary: "按有效 X 排序，连续三个有效观测的后向移动平均。", engine: 'echarts' },
  { id: 'step-response', name: "阶梯输入 + 响应曲线", category: 'compare', categoryName: '比较与趋势', summary: "共同量纲下输入用右连续阶梯，响应以折线表示。", engine: 'echarts' },
  { id: 'normalized-stack', name: "百分比堆叠柱 + 100% 参考线", category: 'compare', categoryName: '比较与趋势', summary: "对各行全部有效非负分量按行总量归一化，缺失或零总量不绘制。", engine: 'echarts' },
  { id: 'bar-line-dual', name: "柱状图 + 折线双 Y 轴", category: 'compare', categoryName: '比较与趋势', summary: "不同单位的柱状量与连续响应折线；左轴柱、右轴线。", engine: 'echarts' },
  { id: 'stacked-bar-total', name: "堆叠柱状图 + 合计折线", category: 'compare', categoryName: '比较与趋势', summary: "多组分非负值堆叠，叠加各类别的完整合计曲线。", engine: 'echarts' },
  { id: 'stacked-area', name: "多组分堆叠面积图", category: 'compare', categoryName: '比较与趋势', summary: "展示同单位非负组分随实际数值时间的占比及总量演变。", engine: 'echarts' },
  { id: 'observed-model', name: "实验散点 + 模型拟合曲线", category: 'compare', categoryName: '比较与趋势', summary: "导入真实时间、观测与计算值，散点和预测折线叠加；不自动拟合。", engine: 'echarts' },
  { id: 'parity-plot', name: "预测–实测散点 + 1:1 参考线", category: 'matrix', categoryName: '矩阵与关联', summary: "同尺度的预测与实测对比，自动生成 1:1 基准线。", engine: 'echarts' },
  { id: 'pareto', name: "Pareto 排序柱 + 累计百分比折线", category: 'evaluation', categoryName: '评价、流向与三维', summary: "按非负贡献降序排列，右轴累计百分比及 80% 参考线。", engine: 'echarts' },
  {
    id: 'e-critic-heatmap',
    name: 'E-CRITIC-TOPSIS 综合指数热力图',
    category: 'paper',
    categoryName: '论文同款',
    summary: '图 4.15a：8 模式 × 5 阶段综合指数 E 与 Ⅰ–Ⅴ 级分级。修改表格后实时重算。',
    paperFigure: '图 4.15a',
    engine: 'echarts',
  },
  {
    id: 'stage-mean-decay',
    name: '阶段均值衰减与最优停注窗口图',
    category: 'paper',
    categoryName: '论文同款',
    summary: '图 4.15b：阶段均值 E、最优模式 Emax、S2–S3 停注窗口与 Fisher-Jenks 阈值线。',
    paperFigure: '图 4.15b',
    engine: 'echarts',
  },
  {
    id: 'critic-weights',
    name: 'E-CRITIC 客观权重对比图',
    category: 'paper',
    categoryName: '论文同款',
    summary: '图 4.16a：各阶段改进 CRITIC 客观权重堆叠柱，修改表格后实时重算。',
    paperFigure: '图 4.16a',
    engine: 'echarts',
  },
  {
    id: 'mc-winrate',
    name: '蒙特卡洛工况胜率分布图',
    category: 'paper',
    categoryName: '论文同款',
    summary: '图 4.16b：T0 与 S1–S4 在 20,000 次权重扰动下的全局最优胜率。',
    paperFigure: '图 4.16b',
    engine: 'echarts',
  },
  {
    id: 'grouped-bar-error',
    name: '带误差棒分组柱状图',
    category: 'compare',
    categoryName: '比较与趋势',
    summary: '分组均值、SD/SE 误差线与显著性标记 * / ** / ***。',
    engine: 'echarts',
  },
  {
    id: 'multi-line-ci',
    name: '多序列学术折线图',
    category: 'compare',
    categoryName: '比较与趋势',
    summary: '多序列折线、置信区间阴影带，以及图例外置或内嵌。',
    engine: 'echarts',
  },
  {
    id: 'dual-axis',
    name: '双 Y 轴衰减 / 响应曲线',
    category: 'compare',
    categoryName: '比较与趋势',
    summary: '左轴过程量与右轴响应量共用时间轴，适合驱替与衰减曲线。',
    engine: 'echarts',
  },
  {
    id: 'box-scatter',
    name: '箱线图 + 散点叠加',
    category: 'distribution',
    categoryName: '分布与统计',
    summary: '四分位箱体、中位数线、均值菱形与原始观测点。',
    engine: 'echarts',
  },
  {
    id: 'kde-hist',
    name: '核密度 / 直方图对比',
    category: 'distribution',
    categoryName: '分布与统计',
    summary: '多组直方图与高斯核密度曲线叠加，便于比较分布形态。',
    engine: 'echarts',
  },
  {
    id: 'corr-heatmap',
    name: 'Pearson 相关性热力图',
    category: 'matrix',
    categoryName: '矩阵与关联',
    summary: '标注相关系数 r，可高亮 |r| ≥ 0.75 的共线对，并切换 RdBu / PuOr。',
    engine: 'echarts',
  },
  {
    id: 'bubble-regression',
    name: '气泡散点回归图',
    category: 'matrix',
    categoryName: '矩阵与关联',
    summary: '气泡大小编码第三变量，叠加最小二乘拟合线与 R²。',
    engine: 'echarts',
  },
  {
    id: 'radar',
    name: '多维指标综合雷达图',
    category: 'evaluation',
    categoryName: '评价、流向与三维',
    summary: '多方案在同一指标体系上的叠加对比。',
    engine: 'echarts',
  },
  {
    id: 'sankey',
    name: '桑基图',
    category: 'evaluation',
    categoryName: '评价、流向与三维',
    summary: '能量流、瓦斯流向或指标流转的守恒可视化。',
    engine: 'echarts',
  },
  {
    id: 'surface-3d',
    name: '3D 响应曲面图',
    category: 'evaluation',
    categoryName: '评价、流向与三维',
    summary: 'Plotly 交互旋转、缩放与视角复位，用于双因素响应面。',
    engine: 'plotly',
  },
]

export function normalizeTemplateId(id: string): TemplateId {
  if (id === 'critic-mc-weights') return 'critic-weights'
  return TEMPLATES.some((template) => template.id === id) ? (id as TemplateId) : 'e-critic-heatmap'
}

export function templateById(id: string): TemplateMeta {
  const normalized = normalizeTemplateId(id)
  return TEMPLATES.find((template) => template.id === normalized) ?? TEMPLATES[0]
}

export function isPaperTemplate(
  id: TemplateId,
): id is 'e-critic-heatmap' | 'stage-mean-decay' | 'critic-weights' | 'mc-winrate' {
  return id === 'e-critic-heatmap' || id === 'stage-mean-decay' || id === 'critic-weights' || id === 'mc-winrate'
}

export const DEFAULT_SHEETS: Record<
  Exclude<TemplateId, 'e-critic-heatmap' | 'stage-mean-decay' | 'critic-weights' | 'mc-winrate'>,
  Sheet
> = {
  'raincloud': { columns: ["组别","观测值"], rows: [["CP","1.2"],["CP","1.5"],["CP","1.8"],["CP","1.9"],["CP","2.3"],["CF","2.1"],["CF","2.4"],["CF","2.5"],["CF","2.8"],["CF","3.2"],["LD","2.8"],["LD","3.0"],["LD","3.2"],["LD","3.5"],["LD","3.8"]] },
  'joint-marginal': { columns: ["X","Y"], rows: [["1.2","1.3"],["1.8","1.7"],["2.1","2.3"],["2.6","2.4"],["3.0","3.2"],["3.8","3.7"],["4.2","4.4"],["4.8","4.6"]] },
  'model-residual': { columns: ["时间 (min)","实测","预测"], rows: [["0","0.05","0.04"],["10","0.18","0.16"],["30","0.32","0.35"],["60","0.51","0.49"],["120","0.76","0.78"],["240","0.91","0.90"]] },
  'inset-zoom': { columns: ["时间 (min)","响应 A","响应 B"], rows: [["0","0.05","0.04"],["10","0.18","0.16"],["30","0.32","0.35"],["60","0.51","0.49"],["120","0.76","0.78"],["240","0.91","0.90"]] },
  'ridge-density': { columns: ["组别","观测值"], rows: [["CP","1.2"],["CP","1.5"],["CP","1.8"],["CP","1.9"],["CP","2.3"],["CF","2.1"],["CF","2.4"],["CF","2.5"],["CF","2.8"],["CF","3.2"],["LD","2.8"],["LD","3.0"],["LD","3.2"],["LD","3.5"],["LD","3.8"]] },
  'cluster-heatmap': { columns: ["样本","A","B","C","D"], rows: [["S1","1","2","2","1"],["S2","1.2","2.1","1.8","1.2"],["S3","5","4","6","5"],["S4","5.2","4.3","5.8","5.1"],["S5","2.5","3","3.2","2.8"]] },
  'taylor-diagram': { columns: ["实测","模型 A","模型 B"], rows: [["1","1.1","1.7"],["2","1.9","2.4"],["3","3.2","2.8"],["4","3.8","4.1"],["5","4.9","4.4"],["6","6.1","5.3"]] },
  'surface-contour': { columns: ["时间 (min)","0.4","0.6","0.8","1.0"], rows: [["10","12","18","22","27"],["30","22","30","38","42"],["60","32","44","50","56"],["120","41","53","62","68"]] },
  'forest-interval': { columns: ["指标","估计","下限","上限"], rows: [["A","0.25","0.10","0.40"],["B","-0.10","-0.28","0.08"],["C","0.42","0.25","0.59"],["D","0.15","0.02","0.28"]] },
  'bland-altman': { columns: ["方法 A","方法 B"], rows: [["1.2","1.3"],["1.8","1.7"],["2.1","2.3"],["2.6","2.4"],["3.0","3.2"],["3.8","3.7"],["4.2","4.4"],["4.8","4.6"]] },
  'ecdf': { columns: ["组别","观测值"], rows: [["CP","1.2"],["CP","1.5"],["CP","1.8"],["CP","1.9"],["CP","2.3"],["CF","2.1"],["CF","2.4"],["CF","2.5"],["CF","2.8"],["CF","3.2"],["LD","2.8"],["LD","3.0"],["LD","3.2"],["LD","3.5"],["LD","3.8"]] },
  'qq-normal': { columns: ["组别","观测值"], rows: [["CP","1.2"],["CP","1.5"],["CP","1.8"],["CP","1.9"],["CP","2.3"],["CF","2.1"],["CF","2.4"],["CF","2.5"],["CF","2.8"],["CF","3.2"],["LD","2.8"],["LD","3.0"],["LD","3.2"],["LD","3.5"],["LD","3.8"]] },
  'waterfall-change': { columns: ["阶段","增减量"], rows: [["初始","15"],["增量 A","12"],["损失 B","-5"],["增量 C","8"],["损失 D","-3"]] },
  'dumbbell': { columns: ["类别","前","后"], rows: [["CP","12","16"],["CF","18","22"],["Sin","20","25"],["LD","24","31"]] },
  'slope-graph': { columns: ["类别","前","后"], rows: [["CP","12","16"],["CF","18","22"],["Sin","20","25"],["LD","24","31"]] },
  'lollipop': { columns: ["类别","值"], rows: [["CP","12"],["CF","18"],["Sin","20"],["LD","24"]] },
  'control-chart': { columns: ["序号","观测值"], rows: [["1","3.1"],["2","3.4"],["3","3.2"],["4","3.7"],["5","3.5"],["6","3.9"],["7","4.0"],["8","3.8"],["9","4.2"]] },
  'rolling-mean': { columns: ["时间","观测值"], rows: [["1","3.1"],["2","3.4"],["3","3.2"],["4","3.7"],["5","3.5"],["6","3.9"],["7","4.0"],["8","3.8"],["9","4.2"]] },
  'step-response': { columns: ["时间","输入","响应"], rows: [["0","0","0"],["10","1","0.2"],["20","1","0.5"],["40","1","0.8"],["60","0","0.6"],["90","0","0.3"]] },
  'normalized-stack': { columns: ["阶段","A","B","C"], rows: [["S1","12","7","3"],["S2","8","12","4"],["S3","5","14","9"],["S4","3","10","16"]] },
  'bar-line-dual': { columns: ["阶段","累计产量 (mL)","CH4浓度 (%)"], rows: [["S1","12","78"],["S2","26","61"],["S3","43","40"],["S4","55","25"]] },
  'stacked-bar-total': { columns: ["阶段","CH4","N2"], rows: [["S1","32","8"],["S2","28","18"],["S3","19","27"],["S4","12","40"]] },
  'stacked-area': { columns: ["时间 (min)","CH4","N2"], rows: [["0","80","20"],["10","72","28"],["30","55","45"],["60","36","64"],["120","18","82"]] },
  'observed-model': { columns: ["时间 (min)","实验恢复率","模型恢复率"], rows: [["0","0","0"],["10","0.14","0.13"],["30","0.32","0.34"],["60","0.53","0.51"],["120","0.77","0.75"],["240","0.91","0.92"]] },
  'parity-plot': { columns: ["实测值","预测值"], rows: [["0.12","0.13"],["0.28","0.25"],["0.42","0.44"],["0.59","0.56"],["0.76","0.79"],["0.91","0.89"]] },
  'pareto': { columns: ["因素","贡献量"], rows: [["因素 A","46"],["因素 B","24"],["因素 C","15"],["因素 D","9"],["因素 E","6"]] },
  'grouped-bar-error': {
    columns: ['注气模式', '对照组', '对照组SD', '实验组', '实验组SD', '显著性'],
    rows: [
      ['CP', '11.8', '1.2', '16.4', '1.5', '*'],
      ['CF', '12.1', '1.0', '19.8', '1.3', '**'],
      ['LD-100', '12.4', '1.1', '24.6', '1.6', '***'],
      ['LD-80', '12.0', '1.3', '21.2', '1.4', '**'],
      ['Sin-120', '11.6', '1.1', '18.9', '1.2', '*'],
      ['Sin-80', '11.9', '1.0', '17.1', '1.3', 'ns'],
    ],
  },
  'multi-line-ci': {
    columns: ['时间_min', 'LD-100', 'LD-100下限', 'LD-100上限', 'CF', 'CF下限', 'CF上限', 'CP', 'CP下限', 'CP上限'],
    rows: [
      ['0', '78.4', '76.2', '80.6', '77.9', '75.8', '80.0', '78.1', '76.0', '80.2'],
      ['20', '71.2', '69.0', '73.4', '68.5', '66.4', '70.6', '74.8', '72.6', '77.0'],
      ['40', '62.8', '60.5', '65.1', '57.4', '55.2', '59.6', '69.2', '67.0', '71.4'],
      ['60', '51.6', '49.4', '53.8', '46.1', '43.9', '48.3', '61.5', '59.2', '63.8'],
      ['90', '38.4', '36.2', '40.6', '33.8', '31.6', '36.0', '52.7', '50.4', '55.0'],
      ['120', '28.1', '26.0', '30.2', '24.6', '22.5', '26.7', '44.3', '42.0', '46.6'],
      ['180', '18.6', '16.7', '20.5', '16.2', '14.4', '18.0', '35.8', '33.6', '38.0'],
      ['240', '12.4', '10.8', '14.0', '11.1', '9.6', '12.6', '29.4', '27.3', '31.5'],
    ],
  },
  'dual-axis': {
    columns: ['时间_min', '注氮流量', 'CH4体积分数'],
    rows: [
      ['0', '0', '78.6'],
      ['15', '120', '74.2'],
      ['30', '120', '66.8'],
      ['45', '120', '58.1'],
      ['60', '120', '49.4'],
      ['90', '80', '36.7'],
      ['120', '40', '27.5'],
      ['150', '0', '22.8'],
      ['180', '0', '20.1'],
      ['240', '0', '18.4'],
    ],
  },
  'box-scatter': {
    columns: ['组别', '渗透率_mD'],
    rows: [
      ['原煤', '0.38'], ['原煤', '0.41'], ['原煤', '0.36'], ['原煤', '0.44'], ['原煤', '0.40'], ['原煤', '0.47'], ['原煤', '0.39'],
      ['CP', '0.52'], ['CP', '0.49'], ['CP', '0.55'], ['CP', '0.51'], ['CP', '0.58'], ['CP', '0.47'], ['CP', '0.53'],
      ['CF', '0.61'], ['CF', '0.57'], ['CF', '0.64'], ['CF', '0.59'], ['CF', '0.66'], ['CF', '0.55'], ['CF', '0.62'],
      ['LD-100', '0.78'], ['LD-100', '0.74'], ['LD-100', '0.81'], ['LD-100', '0.76'], ['LD-100', '0.85'], ['LD-100', '0.72'], ['LD-100', '0.79'],
      ['Sin-120', '0.58'], ['Sin-120', '0.54'], ['Sin-120', '0.61'], ['Sin-120', '0.56'], ['Sin-120', '0.63'], ['Sin-120', '0.52'], ['Sin-120', '0.59'],
    ],
  },
  'kde-hist': {
    columns: ['组别', '孔径_nm'],
    rows: [
      ['原煤', '1.8'], ['原煤', '2.1'], ['原煤', '2.4'], ['原煤', '2.0'], ['原煤', '2.6'], ['原煤', '1.9'], ['原煤', '2.3'], ['原煤', '2.8'], ['原煤', '2.2'], ['原煤', '2.5'], ['原煤', '1.7'], ['原煤', '2.7'],
      ['注氮后', '2.6'], ['注氮后', '3.1'], ['注氮后', '3.4'], ['注氮后', '2.9'], ['注氮后', '3.8'], ['注氮后', '3.2'], ['注氮后', '3.6'], ['注氮后', '4.1'], ['注氮后', '3.0'], ['注氮后', '3.5'], ['注氮后', '2.8'], ['注氮后', '3.9'],
      ['周期变流', '3.2'], ['周期变流', '3.8'], ['周期变流', '4.2'], ['周期变流', '3.6'], ['周期变流', '4.6'], ['周期变流', '4.0'], ['周期变流', '4.4'], ['周期变流', '5.1'], ['周期变流', '3.9'], ['周期变流', '4.3'], ['周期变流', '3.5'], ['周期变流', '4.8'],
    ],
  },
  'corr-heatmap': {
    columns: ['指标', 'CCP', 'TSC', 'CNI', 'ICP', 'INP'],
    rows: [
      ['CCP', '1.000', '-0.972', '-0.989', '-0.878', '-0.214'],
      ['TSC', '-0.972', '1.000', '0.968', '0.938', '0.186'],
      ['CNI', '-0.989', '0.968', '1.000', '0.858', '0.241'],
      ['ICP', '-0.878', '0.938', '0.858', '1.000', '0.102'],
      ['INP', '-0.214', '0.186', '0.241', '0.102', '1.000'],
    ],
  },
  'bubble-regression': {
    columns: ['样品', '渗透率_mD', '解吸量_mL_g', '孔隙率_%'],
    rows: [
      ['A1', '0.36', '6.8', '4.2'],
      ['A2', '0.42', '7.4', '4.6'],
      ['A3', '0.48', '8.1', '5.1'],
      ['A4', '0.55', '8.9', '5.4'],
      ['A5', '0.61', '9.6', '5.8'],
      ['A6', '0.68', '10.4', '6.2'],
      ['A7', '0.74', '11.1', '6.5'],
      ['A8', '0.81', '11.8', '6.9'],
      ['A9', '0.88', '12.6', '7.3'],
      ['A10', '0.95', '13.2', '7.6'],
    ],
  },
  radar: {
    columns: ['指标', 'CP', 'CF', 'LD-100', 'Sin-120'],
    rows: [
      ['增产能力', '0.72', '0.81', '0.93', '0.76'],
      ['驱替效率', '0.64', '0.78', '0.88', '0.71'],
      ['经济性', '0.58', '0.69', '0.74', '0.66'],
      ['稳定性', '0.81', '0.73', '0.79', '0.84'],
      ['安全性', '0.77', '0.75', '0.82', '0.80'],
      ['可操作性', '0.70', '0.68', '0.76', '0.72'],
    ],
  },
  sankey: {
    columns: ['来源', '去向', '流量'],
    rows: [
      ['煤层吸附瓦斯', '解吸瓦斯', '86'],
      ['煤层游离瓦斯', '解吸瓦斯', '24'],
      ['解吸瓦斯', '采出气', '71'],
      ['解吸瓦斯', '残余瓦斯', '39'],
      ['注入氮气', '驱替前缘', '64'],
      ['驱替前缘', '采出气', '41'],
      ['驱替前缘', '煤体滞留', '23'],
      ['采出气', '甲烷产品', '58'],
      ['采出气', '氮气尾气', '54'],
    ],
  },
  'surface-3d': {
    columns: ['时间_min', '0.4MPa', '0.6MPa', '0.8MPa', '1.0MPa', '1.2MPa'],
    rows: [
      ['20', '18.2', '22.4', '26.1', '28.8', '30.2'],
      ['40', '24.6', '30.8', '36.4', '40.1', '42.0'],
      ['60', '29.8', '37.2', '44.6', '49.3', '51.6'],
      ['90', '34.1', '42.8', '51.2', '56.8', '59.4'],
      ['120', '36.8', '46.1', '55.4', '61.2', '64.0'],
      ['180', '38.4', '48.2', '57.9', '63.8', '66.5'],
      ['240', '39.1', '49.0', '58.8', '64.7', '67.4'],
    ],
  },
}

export function defaultSheet(templateId: TemplateId): Sheet {
  if (isPaperTemplate(templateId)) {
    return { columns: ['阶段', '模式'], rows: [] }
  }
  return structuredClone(DEFAULT_SHEETS[templateId])
}
