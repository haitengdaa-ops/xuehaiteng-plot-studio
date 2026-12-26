import type { FigureStyle, StylePresetId, TemplateId } from '../types'

export const STYLE_PRESETS: Record<
  StylePresetId,
  { name: string; fontFamily: string; fontSize: number; titleSize: number; lineWidth: number; tickDirection: 'in' | 'out' }
> = {
  nature: {
    name: 'Nature',
    fontFamily: '"Arial", "Helvetica Neue", "Noto Sans SC", sans-serif',
    fontSize: 9,
    titleSize: 11,
    lineWidth: 1.2,
    tickDirection: 'in',
  },
  science: {
    name: 'Science',
    fontFamily: '"Helvetica Neue", "Arial", "Noto Sans SC", sans-serif',
    fontSize: 9,
    titleSize: 11,
    lineWidth: 1.15,
    tickDirection: 'in',
  },
  ieee: {
    name: 'IEEE',
    fontFamily: '"Times New Roman", "Noto Serif SC", "Source Han Serif SC", serif',
    fontSize: 8.5,
    titleSize: 10,
    lineWidth: 1,
    tickDirection: 'in',
  },
  cncore: {
    name: '中文核心',
    fontFamily: '"Source Han Serif SC", "Noto Serif SC", "Songti SC", "SimSun", "STSong", serif',
    fontSize: 9,
    titleSize: 12,
    lineWidth: 1.1,
    tickDirection: 'in',
  },
}

export const SIZE_PRESETS = [
  { id: 'single', name: '单栏 8.5 cm', widthCm: 8.5, heightCm: 6.4 },
  { id: 'onehalf', name: '1.5 栏 12 cm', widthCm: 12, heightCm: 7.2 },
  { id: 'double', name: '双栏 17.5 cm', widthCm: 17.5, heightCm: 8.2 },
  { id: 'paper', name: '论文双联 18.2 cm', widthCm: 18.2, heightCm: 8.6 },
]

const BASE_STYLE: FigureStyle = {
  preset: 'nature',
  paletteId: 'nature',
  title: '',
  subtitle: '',
  xlabel: '',
  ylabel: '',
  y2label: '',
  fontSize: 9,
  titleSize: 11,
  lineWidth: 1.2,
  tickDirection: 'in',
  showGrid: true,
  showLegend: true,
  legendPosition: 'bottom',
  showLabels: true,
  widthCm: 17.5,
  heightCm: 8.2,
  fontFamily: STYLE_PRESETS.nature.fontFamily,
  continuousColormap: 'YlGnBu',
  highlightCollinear: true,
  errorType: 'SD',
}

export function defaultStyle(templateId: TemplateId): FigureStyle {
  const style = { ...BASE_STYLE }
  const titles: Record<TemplateId, Partial<FigureStyle>> = {
    'e-critic-heatmap': {
      title: '跨阶段统一综合指数 E 与阶段均值衰减',
      ylabel: '综合评价指数 E',
      widthCm: 18.2,
      heightCm: 10.6,
      paletteId: 'ylgnbu',
      continuousColormap: 'YlGnBu',
      legendPosition: 'bottom',
    },
    'critic-mc-weights': {
      title: '改进 CRITIC 客观权重与蒙特卡洛全局胜率',
      ylabel: '改进 CRITIC 客观权重 (%)',
      y2label: '蒙特卡洛全局最优胜率 Popt (%)',
      widthCm: 18.2,
      heightCm: 10.2,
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
      widthCm: 14,
      heightCm: 10,
      continuousColormap: 'Viridis',
    },
  }
  return { ...style, ...titles[templateId] }
}

export function applyPreset(style: FigureStyle, preset: StylePresetId): FigureStyle {
  const spec = STYLE_PRESETS[preset]
  return {
    ...style,
    preset,
    fontFamily: spec.fontFamily,
    fontSize: spec.fontSize,
    titleSize: spec.titleSize,
    lineWidth: spec.lineWidth,
    tickDirection: spec.tickDirection,
  }
}
