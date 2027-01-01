import { normalizeCustomPalette } from './palettes'
import { normalizeObjects } from '../charts/canvasObjects'
import { normalizeLinePreset, normalizeSeriesLineStyles } from '../charts/lineStyles'
import { normalizeChartOptions, normalizeSeriesChartStyles } from '../charts/chartStyles'
import { DEFAULT_FIGURE_FONT, PRESET_FONTS, titleSizeOf } from './fonts'
import type { AxisSide, AxisTickStyle, AxisSpines, FigureStyle, StylePresetId, TemplateId, TickMode } from '../types'

const L_SPINES: AxisSpines = { top: false, bottom: true, left: true, right: false }
const BOX_SPINES: AxisSpines = { top: true, bottom: true, left: true, right: true }

export const STYLE_PRESETS: Record<
  StylePresetId,
  {
    name: string
    fontFamily: string
    fontSize: number
    titleSize: number
    lineWidth: number
    tickDirection: 'in' | 'out'
    spines: AxisSpines
    axisLineWidth: number
  }
> = {
  nature: {
    name: 'Nature',
    fontFamily: PRESET_FONTS.nature.fontFamily,
    fontSize: PRESET_FONTS.nature.fontSize,
    titleSize: titleSizeOf(PRESET_FONTS.nature.fontSize),
    lineWidth: 1.2,
    tickDirection: 'in',
    spines: L_SPINES,
    axisLineWidth: 1,
  },
  science: {
    name: 'Science',
    fontFamily: PRESET_FONTS.science.fontFamily,
    fontSize: PRESET_FONTS.science.fontSize,
    titleSize: titleSizeOf(PRESET_FONTS.science.fontSize),
    lineWidth: 1.15,
    tickDirection: 'in',
    spines: L_SPINES,
    axisLineWidth: 1,
  },
  ieee: {
    name: 'IEEE',
    fontFamily: PRESET_FONTS.ieee.fontFamily,
    fontSize: PRESET_FONTS.ieee.fontSize,
    titleSize: titleSizeOf(PRESET_FONTS.ieee.fontSize),
    lineWidth: 1,
    tickDirection: 'in',
    spines: BOX_SPINES,
    axisLineWidth: 1,
  },
  cncore: {
    name: '中文核心',
    fontFamily: PRESET_FONTS.cncore.fontFamily,
    fontSize: PRESET_FONTS.cncore.fontSize,
    titleSize: titleSizeOf(PRESET_FONTS.cncore.fontSize),
    lineWidth: 1.1,
    tickDirection: 'in',
    spines: BOX_SPINES,
    axisLineWidth: 1.2,
  },
}

export const SIZE_PRESETS = [
  { id: 'single', name: '单栏 8.5 cm', widthCm: 8.5, heightCm: 6.4 },
  { id: 'onehalf', name: '1.5 栏 12 cm', widthCm: 12, heightCm: 7.2 },
  { id: 'double', name: '双栏 17.5 cm', widthCm: 17.5, heightCm: 8.2 },
  { id: 'paper', name: '论文单图 14 cm', widthCm: 14, heightCm: 9.2 },
]

const BASE_STYLE: FigureStyle = {
  preset: 'nature',
  paletteId: 'nature',
  title: '',
  subtitle: '',
  xlabel: '',
  ylabel: '',
  y2label: '',
  fontSize: STYLE_PRESETS.nature.fontSize,
  titleSize: STYLE_PRESETS.nature.titleSize,
  lineWidth: 2.2,
  barWidthPct: 54,
  barBorderRadius: 0,
  symbolSize: 7,
  seriesOpacity: 95,
  barBorderWidth: 0,
  tickDirection: 'in',
  majorTick: 'in',
  minorTick: 'none',
  minorTickSplit: 4,
  axisLineWidth: 1,
  spines: { ...L_SPINES },
  showGrid: true,
  showLegend: true,
  legendPosition: 'bottom',
  showLabels: true,
  showDataLabels: true,
  showTitle: true,
  showXAxisName: true,
  showYAxisName: true,
  showXTicks: true,
  showYTicks: true,
  showSignificance: true,
  widthCm: 14,
  heightCm: 9,
  fontFamily: DEFAULT_FIGURE_FONT,
  numberDecimals: 2,
  continuousColormap: 'YlGnBu',
  highlightCollinear: true,
  errorType: 'SD',
  elementStyles: {},
}

export function defaultStyle(templateId: TemplateId): FigureStyle {
  const style = { ...BASE_STYLE }
  const titles: Record<TemplateId, Partial<FigureStyle>> = {
    'scatter-matrix': { title: "散点矩阵 + 对角直方图", xlabel: "变量", ylabel: "变量", y2label: "", widthCm: 12, heightCm: 12, legendPosition: 'bottom', showLegend: false },
    'ternary-scatter': { title: "三元组成图 + 等比例网格", xlabel: "", ylabel: "", y2label: "", widthCm: 12, heightCm: 10, legendPosition: 'bottom', showLegend: true },
    'spectral-waterfall-3d': { title: "三维瀑布光谱曲线", xlabel: "波数", ylabel: "阶段", y2label: "强度", widthCm: 12, heightCm: 10, legendPosition: 'bottom', showLegend: true },
    'contour-observations': { title: "二维等高线 + 实验测点", xlabel: "压力", ylabel: "时间", y2label: "响应", widthCm: 13, heightCm: 10, legendPosition: 'bottom', showLegend: true },
    'surface-observations': { title: "3D 模型曲面 + 实验散点", xlabel: "压力", ylabel: "时间", y2label: "响应", widthCm: 13, heightCm: 11, legendPosition: 'bottom', showLegend: true },
    'pca-biplot': { title: "PCA 主成分双标图", xlabel: "PC1", ylabel: "PC2", y2label: "", widthCm: 12, heightCm: 10, legendPosition: 'bottom', showLegend: true },
    'correlation-triangle': { title: "三角相关性矩阵：色块 + 气泡", xlabel: "变量", ylabel: "变量", y2label: "", widthCm: 12, heightCm: 10, legendPosition: 'bottom', showLegend: false },
    'sobol-intervals': { title: "Sobol 一阶 / 总效应 + 区间", xlabel: "参数", ylabel: "敏感性指数", y2label: "", widthCm: 17.5, heightCm: 11, legendPosition: 'bottom', showLegend: true },
    'vector-scalar-field': { title: "矢量场 + 标量云图", xlabel: "X", ylabel: "Y", y2label: "", widthCm: 13, heightCm: 10, legendPosition: 'bottom', showLegend: true },
    'broken-axis-bars': { title: "断轴柱状图（双区间）", xlabel: "工况", ylabel: "响应", y2label: "", widthCm: 17.5, heightCm: 11, legendPosition: 'bottom', showLegend: false },
    'raincloud': { title: "雨云图：半小提琴 + 箱线 + 散点", xlabel: "组别", ylabel: "观测值", widthCm: 14, heightCm: 10, legendPosition: 'bottom' },
    'joint-marginal': { title: "联合分布：散点 + 双边缘直方图", xlabel: "X", ylabel: "Y", widthCm: 17.5, heightCm: 10, legendPosition: 'bottom' },
    'model-residual': { title: "拟合曲线 + 残差子图", xlabel: "时间 (min)", ylabel: "响应", widthCm: 17.5, heightCm: 10, legendPosition: 'bottom' },
    'inset-zoom': { title: "主图 + 局部放大插图", xlabel: "时间 (min)", ylabel: "响应", widthCm: 14, heightCm: 10, legendPosition: 'bottom' },
    'ridge-density': { title: "山脊密度组合图", xlabel: "观测值", ylabel: "组别", widthCm: 14, heightCm: 10, legendPosition: 'bottom' },
    'cluster-heatmap': { title: "热力图 + 行层次聚类树", xlabel: "指标", ylabel: "样本", widthCm: 17.5, heightCm: 10, legendPosition: 'bottom' },
    'taylor-diagram': { title: "Taylor 泰勒综合评价图", xlabel: "标准差 × r", ylabel: "标准差 × √(1−r²)", widthCm: 14, heightCm: 8.5, legendPosition: 'bottom' },
    'surface-contour': { title: "3D 响应曲面 + 二维等高线", xlabel: "压力 (MPa)", ylabel: "时间 (min)", y2label: '响应值', widthCm: 17.5, heightCm: 10, legendPosition: 'bottom' },
    'forest-interval': { title: "森林图：点估计 + 区间", xlabel: "效应值", ylabel: "指标", widthCm: 14, heightCm: 10, legendPosition: 'bottom' },
    'bland-altman': { title: "Bland–Altman 一致性图", xlabel: "配对均值", ylabel: "A − B", widthCm: 14, heightCm: 10, legendPosition: 'bottom' },
    'ecdf': { title: "经验累积分布 ECDF", xlabel: "观测值", ylabel: "累积概率", widthCm: 14, heightCm: 10, legendPosition: 'bottom' },
    'qq-normal': { title: "正态 Q–Q 图 + 参考线", xlabel: "标准正态理论分位", ylabel: "观测值", widthCm: 14, heightCm: 10, legendPosition: 'bottom' },
    'waterfall-change': { title: "瀑布增减贡献图", xlabel: "阶段", ylabel: "累计值", widthCm: 14, heightCm: 10, legendPosition: 'bottom' },
    'dumbbell': { title: "哑铃图：配对比较", xlabel: "测量值", ylabel: "类别", widthCm: 14, heightCm: 10, legendPosition: 'bottom' },
    'slope-graph': { title: "坡度图：前后变化", xlabel: "阶段", ylabel: "测量值", widthCm: 14, heightCm: 10, legendPosition: 'bottom' },
    'lollipop': { title: "棒棒糖图：线段 + 数值点", xlabel: "类别", ylabel: "数值", widthCm: 14, heightCm: 10, legendPosition: 'bottom' },
    'control-chart': { title: "序列控制图 + 3σ 参考线", xlabel: "序号", ylabel: "观测值", widthCm: 14, heightCm: 10, legendPosition: 'bottom' },
    'rolling-mean': { title: "原始序列 + 三点移动平均", xlabel: "时间", ylabel: "观测值", widthCm: 14, heightCm: 10, legendPosition: 'bottom' },
    'step-response': { title: "阶梯输入 + 响应曲线", xlabel: "时间", ylabel: "归一化响应", widthCm: 14, heightCm: 10, legendPosition: 'bottom' },
    'normalized-stack': { title: "百分比堆叠柱 + 100% 参考线", xlabel: "阶段", ylabel: "贡献 (%)", widthCm: 14, heightCm: 10, legendPosition: 'bottom' },
    'bar-line-dual': { title: "柱状图 + 折线双 Y 轴", xlabel: "阶段", ylabel: "累计产量 (mL)", y2label: "CH4浓度 (%)", widthCm: 12, heightCm: 8, legendPosition: 'bottom' },
    'stacked-bar-total': { title: "堆叠柱状图 + 合计折线", xlabel: "阶段", ylabel: "气体量 (mL)", widthCm: 12, heightCm: 8, legendPosition: 'bottom' },
    'stacked-area': { title: "多组分堆叠面积图", xlabel: "时间 (min)", ylabel: "体积分数 (%)", widthCm: 12, heightCm: 8, legendPosition: 'bottom' },
    'observed-model': { title: "实验散点 + 模型拟合曲线", xlabel: "时间 (min)", ylabel: "甲烷恢复率", widthCm: 12, heightCm: 8, legendPosition: 'bottom' },
    'parity-plot': { title: "预测–实测散点 + 1:1 参考线", xlabel: "实测值", ylabel: "预测值", widthCm: 12, heightCm: 10, legendPosition: 'bottom' },
    'pareto': { title: "Pareto 排序柱 + 累计百分比折线", xlabel: "因素", ylabel: "贡献量", y2label: "累计贡献 (%)", widthCm: 12, heightCm: 8, legendPosition: 'bottom' },
    'e-critic-heatmap': {
      title: '跨阶段统一综合指数 E 与 Fisher-Jenks 分级',
      ylabel: '综合评价指数 E',
      widthCm: 14,
      heightCm: 10.4,
      paletteId: 'ylgnbu',
      continuousColormap: 'YlGnBu',
      showLegend: false,
    },
    'stage-mean-decay': {
      title: '阶段均值衰减与最优停注窗口',
      ylabel: '综合评价指数 E',
      widthCm: 13.5,
      heightCm: 9.2,
      legendPosition: 'bottom',
    },
    'critic-weights': {
      title: '各阶段改进 CRITIC 客观权重分布',
      ylabel: '改进 CRITIC 客观权重 (%)',
      widthCm: 13.5,
      heightCm: 9.2,
      paletteId: 'science',
      legendPosition: 'top',
    },
    'mc-winrate': {
      title: '蒙特卡洛全局最优胜率',
      ylabel: '全局最优胜率 Popt (%)',
      y2label: '全局最优胜率 Popt (%)',
      widthCm: 13.5,
      heightCm: 9.4,
      paletteId: 'science',
      legendPosition: 'top',
    },
    'grouped-bar-error': {
      title: '不同注气模式下的甲烷增产率',
      xlabel: '注气模式',
      ylabel: '甲烷增产率 (%)',
      widthCm: 12,
      heightCm: 8,
    },
    'multi-line-ci': {
      title: '出口甲烷体积分数随注氮时间的变化',
      xlabel: '注氮时间 (min)',
      ylabel: 'CH4 体积分数 (%)',
      widthCm: 12,
      heightCm: 7.6,
      paletteId: 'science',
    },
    'dual-axis': {
      title: '注氮流量与出口瓦斯浓度的耦合响应',
      xlabel: '注氮时间 (min)',
      ylabel: '注氮流量 (mL/min)',
      y2label: 'CH4 体积分数 (%)',
      widthCm: 12,
      heightCm: 7.4,
    },
    'box-scatter': {
      title: '重复实验渗透率分布',
      xlabel: '煤样组别',
      ylabel: '渗透率 (mD)',
      widthCm: 11,
      heightCm: 7.6,
    },
    'kde-hist': {
      title: '孔径分布对比',
      xlabel: '孔径 (nm)',
      ylabel: '概率密度',
      widthCm: 12,
      heightCm: 7.4,
      paletteId: 'lancet',
    },
    'corr-heatmap': {
      title: '评价指标 Pearson 相关矩阵',
      widthCm: 11,
      heightCm: 9,
      continuousColormap: 'RdBu',
      highlightCollinear: true,
    },
    'bubble-regression': {
      title: '解吸量与渗透率的线性关系',
      xlabel: '渗透率 (mD)',
      ylabel: '累计解吸量 (mL/g)',
      widthCm: 11,
      heightCm: 8,
    },
    radar: {
      title: '注气模式多维指标对比',
      widthCm: 11,
      heightCm: 9,
    },
    sankey: {
      title: '含瓦斯煤体驱替过程的气体流向',
      widthCm: 14,
      heightCm: 8,
    },
    'surface-3d': {
      title: '注氮压力—时间响应曲面',
      xlabel: '注氮压力 (MPa)',
      ylabel: '时间 (min)',
      y2label: '驱替效率 (%)',
      widthCm: 13,
      heightCm: 11,
      continuousColormap: 'Viridis',
    },
  }
  return { ...style, ...titles[templateId] }
}

export function resolveAxisTicks(style: FigureStyle, side: AxisSide): AxisTickStyle {
  const own = style.axisTicks?.[side]
  const mode = (value: unknown, fallback: TickMode): TickMode =>
    value === 'in' || value === 'out' || value === 'none' ? value : fallback
  const split = own?.split ?? style.minorTickSplit
  return {
    major: mode(own?.major, mode(style.majorTick, style.tickDirection === 'out' ? 'out' : 'in')),
    minor: mode(own?.minor, mode(style.minorTick, 'none')),
    split: split === 2 || split === 5 ? split : 4,
  }
}
export function patchAxisTicks(style: FigureStyle, side: AxisSide, patch: Partial<AxisTickStyle>): FigureStyle {
  return { ...style, axisTicks: { ...style.axisTicks, [side]: { ...resolveAxisTicks(style, side), ...patch } } }
}
export function allAxisTicks(style: FigureStyle): Record<AxisSide, AxisTickStyle> {
  return { top: resolveAxisTicks(style,'top'), bottom: resolveAxisTicks(style,'bottom'),
    left: resolveAxisTicks(style,'left'), right: resolveAxisTicks(style,'right') }
}

export function normalizeStyle(style: FigureStyle): FigureStyle {
  const preset = STYLE_PRESETS[style.preset] ?? STYLE_PRESETS.nature
  const majorTick: TickMode = style.majorTick ?? (style.tickDirection === 'out' ? 'out' : 'in')
  const minorTick: TickMode = style.minorTick ?? 'none'
  const split = style.minorTickSplit === 2 || style.minorTickSplit === 5 ? style.minorTickSplit : 4
  return {
    ...style,
    fontFamily: style.fontFamily || DEFAULT_FIGURE_FONT,
    numberDecimals: style.numberDecimals === 'auto' || [0,1,2,3,4].includes(Number(style.numberDecimals)) && typeof style.numberDecimals==='number' ? style.numberDecimals : 2,
    majorTick,
    minorTick,
    minorTickSplit: split,
    axisTicks: allAxisTicks(style),
    tickDirection: majorTick === 'out' ? 'out' : 'in',
    axisLineWidth: Number.isFinite(style.axisLineWidth) ? style.axisLineWidth : preset.axisLineWidth,
    spines: {
      top: style.spines?.top ?? preset.spines.top,
      bottom: style.spines?.bottom ?? preset.spines.bottom,
      left: style.spines?.left ?? preset.spines.left,
      right: style.spines?.right ?? preset.spines.right,
    },
    elementStyles: style.elementStyles ?? {},
    canvasObjects: normalizeObjects(style.canvasObjects),
    barWidthPct: clampNumber(style.barWidthPct, 20, 85, 54),
    barBorderRadius: clampNumber(style.barBorderRadius, 0, 10, 0),
    symbolSize: clampNumber(style.symbolSize, 2, 16, 7),
    seriesOpacity: clampNumber(style.seriesOpacity, 30, 100, 95),
    barBorderWidth: clampNumber(style.barBorderWidth, 0, 3, 0),
    lineWidth: clampNumber(style.lineWidth, 1, 6, 2.2),
    legendDrag: normalizeAnchor(style.legendDrag),
    titlePosition: normalizeAnchor(style.titlePosition),
    titleOrient: style.titleOrient === 'vertical' ? 'vertical' : 'horizontal',
    legendOrient: style.legendOrient === 'vertical' || style.legendOrient === 'horizontal' ? style.legendOrient : undefined,
    legendItemGap: clampNumber(style.legendItemGap, 4, 40, 14),
    legendItemSize: clampNumber(style.legendItemSize, 8, 24, 12),
    legendBox: style.legendBox === true,
    legendPosition: LEGEND_POSITIONS.has(style.legendPosition) ? style.legendPosition : 'bottom',
    showLabels: style.showDataLabels ?? style.showLabels,
    showDataLabels: style.showDataLabels ?? style.showLabels,
    showTitle: style.showTitle !== false,
    showXAxisName: style.showXAxisName !== false,
    showYAxisName: style.showYAxisName !== false,
    showXTicks: style.showXTicks !== false,
    showYTicks: style.showYTicks !== false,
    showSignificance: style.showSignificance !== false,
    seriesLabels: style.seriesLabels ?? {},
    hiddenSeries: Array.isArray(style.hiddenSeries) ? style.hiddenSeries.filter((item) => typeof item === 'string') : [],
    seriesColors: style.seriesColors ?? {},
    linePreset: style.linePreset ? normalizeLinePreset(style.linePreset) : undefined,
    lineDualAxis: style.lineDualAxis === true,
    seriesLineStyles: normalizeSeriesLineStyles(style.seriesLineStyles),
    chartPreset: typeof style.chartPreset === 'string' ? style.chartPreset : undefined,
    chartOptions: normalizeChartOptions(style.chartOptions),
    seriesChartStyles: normalizeSeriesChartStyles(style.seriesChartStyles),
    customPalette: normalizeCustomPalette(style.customPalette),
    significanceLabels: style.significanceLabels ?? {},
    dataLabelOverrides: style.dataLabelOverrides ?? {},
  }
}

const LEGEND_POSITIONS = new Set<FigureStyle['legendPosition']>(['top', 'bottom', 'right', 'outside', 'inside', 'topRight', 'topLeft'])

function normalizeAnchor(anchor: FigureStyle['legendDrag']): FigureStyle['legendDrag'] {
  if (!anchor || !Number.isFinite(anchor.leftPct) || !Number.isFinite(anchor.topPct)) return undefined
  return {
    leftPct: Math.round(Math.min(92, Math.max(2, anchor.leftPct)) * 10) / 10,
    topPct: Math.round(Math.min(92, Math.max(2, anchor.topPct)) * 10) / 10,
  }
}

function clampNumber(value: number | undefined, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback
  return Math.min(max, Math.max(min, Number(value)))
}

export function applyPreset(style: FigureStyle, preset: StylePresetId): FigureStyle {
  const spec = STYLE_PRESETS[preset]
  return normalizeStyle({
    ...style,
    preset,
    fontFamily: spec.fontFamily,
    fontSize: spec.fontSize,
    titleSize: spec.titleSize,
    lineWidth: spec.lineWidth,
    tickDirection: spec.tickDirection,
    majorTick: spec.tickDirection,
    axisTicks: undefined,
    spines: { ...spec.spines },
    axisLineWidth: spec.axisLineWidth,
  })
}

export function isDualAxisTemplate(id: TemplateId): boolean {
  return id === 'dual-axis' || id === 'bar-line-dual' || id === 'pareto'
}

export function isPlotlyTemplate(id: TemplateId): boolean {
  return id === 'surface-3d' || id === 'surface-contour' || id === 'spectral-waterfall-3d' || id === 'contour-observations' || id === 'surface-observations'
}

export function isCartesianTemplate(templateId: TemplateId): boolean {
  return templateId !== 'radar' && templateId !== 'sankey' && !isPlotlyTemplate(templateId)
}
