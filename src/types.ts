export type TemplateId =
  | 'e-critic-heatmap'
  | 'stage-mean-decay'
  | 'critic-weights'
  | 'mc-winrate'
  | 'grouped-bar-error'
  | 'multi-line-ci'
  | 'dual-axis'
  | 'box-scatter'
  | 'kde-hist'
  | 'corr-heatmap'
  | 'bubble-regression'
  | 'radar'
  | 'sankey'
  | 'surface-3d'
  | 'bar-line-dual'
  | 'stacked-bar-total'
  | 'stacked-area'
  | 'observed-model'
  | 'parity-plot'
  | 'pareto'
  | 'raincloud'
  | 'joint-marginal'
  | 'model-residual'
  | 'inset-zoom'
  | 'ridge-density'
  | 'cluster-heatmap'
  | 'taylor-diagram'
  | 'surface-contour'
  | 'forest-interval'
  | 'bland-altman'
  | 'ecdf'
  | 'qq-normal'
  | 'waterfall-change'
  | 'dumbbell'
  | 'slope-graph'
  | 'lollipop'
  | 'control-chart'
  | 'rolling-mean'
  | 'step-response'
  | 'normalized-stack'
  | 'scatter-matrix'
  | 'ternary-scatter'
  | 'spectral-waterfall-3d'
  | 'contour-observations'
  | 'surface-observations'
  | 'pca-biplot'
  | 'correlation-triangle'
  | 'sobol-intervals'
  | 'vector-scalar-field'
  | 'broken-axis-bars'

export type CategoryId = 'paper' | 'compare' | 'distribution' | 'matrix' | 'evaluation'

export type PaletteId =
  | 'nature'
  | 'science'
  | 'lancet'
  | 'bmj'
  | 'viridis'
  | 'ylgnbu'
  | 'gray'

export type StylePresetId = 'nature' | 'science' | 'ieee' | 'cncore'

export type Sheet = {
  columns: string[]
  rows: string[][]
}

export type PaperStageId = 'T0' | 'S1' | 'S2' | 'S3' | 'S4'

export type PaperStage = {
  id: PaperStageId
  label: string
  shortLabel: string
  indicators: string[]
  modes: string[]
  values: number[][]
  gpr: number[]
}

export type AxisSpines = {
  top: boolean
  bottom: boolean
  left: boolean
  right: boolean
}

export type TickMode = 'in' | 'out' | 'none'
export type AxisSide = keyof AxisSpines
export type AxisTickStyle = { major: TickMode; minor: TickMode; split: 2 | 4 | 5 }

export type ChartTextTarget =
  | 'title'
  | 'xAxisName'
  | 'yAxisName'
  | 'xAxisTicks'
  | 'yAxisTicks'
  | 'legend'
  | 'dataLabels'
  | 'significance'

export type NumberFormatKind = 'auto' | 'fixed' | 'scientific' | 'percent' | 'thousands'

export type ElementTextStyle = {
  text?: string
  fontFamily?: string
  fontSize?: number
  fontWeight?: 'normal' | 'bold'
  fontStyle?: 'normal' | 'italic'
  color?: string
  numberFormat?: NumberFormatKind
  decimals?: 'auto' | 0 | 1 | 2 | 3 | 4
  rotate?: 0 | 30 | 45 | 90
}

export type ChartAnchor = {
  leftPct: number
  topPct: number
}

export type LinePresetId = 'single' | 'dual' | 'markers' | 'scatter' | 'dashed' | 'dotted' | 'smooth' | 'step' | 'area' | 'error'
export type LineDash = 'solid' | 'dashed' | 'dotted' | 'dashdot' | 'double' | 'none'
export type ArrowHead = 'none' | 'open' | 'filled' | 'triangle' | 'double'
export type MarkerShape = 'circle' | 'rect' | 'triangle' | 'diamond' | 'cross' | 'none'
export type SeriesLineStyle = {
  lineWidth?: number
  lineType?: LineDash
  marker?: MarkerShape
  markerSize?: number
  markerFilled?: boolean
  smooth?: boolean
  step?: boolean
  area?: boolean
  showLine?: boolean
  errorBand?: boolean
  yAxisIndex?: 0 | 1
  opacity?: number
  arrowHead?: ArrowHead
  arrowSize?: number
}

export type ChartFamily =
  | 'line'
  | 'scatter'
  | 'bar'
  | 'area'
  | 'box'
  | 'histogram'
  | 'radar'
  | 'heatmap'
  | 'contour'
  | 'flow'

export type BarLayout = 'grouped' | 'stacked' | 'percent' | 'horizontal'
export type AreaMode = 'stacked' | 'percent' | 'overlay'
export type HistMode = 'filled' | 'step'
export type HatchPattern = 'none' | 'slash' | 'backslash' | 'cross' | 'dot'

export type ChartOptions = {
  barLayout?: BarLayout
  showErrorBars?: boolean
  showValueLabels?: boolean
  hatch?: HatchPattern
  areaMode?: AreaMode
  areaOpacity?: number
  areaLine?: boolean
  showPoints?: boolean
  notch?: boolean
  showMean?: boolean
  histBins?: number
  histMode?: HistMode
  histDensity?: boolean
  radarFill?: boolean
  radarMarkers?: boolean
  contourLines?: boolean
  contourLabels?: boolean
  heatLabels?: boolean
  heatBorder?: boolean
  scatterConnect?: boolean
  scatterFit?: boolean
  sankeyGradient?: boolean
}

export type SeriesChartStyle = {
  color?: string
  marker?: MarkerShape
  markerSize?: number
  markerFilled?: boolean
  edge?: boolean
  lineWidth?: number
  lineType?: LineDash
  showLine?: boolean
  opacity?: number
  hatch?: HatchPattern
  arrowHead?: ArrowHead
  arrowSize?: number
}

export type CanvasObjectKind = 'text' | 'arrow' | 'rect' | 'ellipse'
export type CanvasObject = {
  id: string; kind: CanvasObjectKind; name: string
  x: number; y: number; w: number; h: number; rotation: number
  text: string; fontSize: number; fontFamily: string; bold: boolean; vertical: boolean
  color: string; fill: string; filled: boolean; strokeWidth: number; opacity: number
  visible: boolean; locked: boolean
}
export type FigureStyle = {
  canvasObjects?: CanvasObject[]
  /** Independent paper-relative axis title overrides, keyed by renderer/axis index. */
  axisTitleOverrides?: Record<string, Partial<CanvasObject>>
  elementStyles?: Partial<Record<ChartTextTarget, ElementTextStyle>>
  legendDrag?: ChartAnchor
  titlePosition?: ChartAnchor
  titleOrient?: 'horizontal' | 'vertical'
  preset: StylePresetId
  paletteId: PaletteId
  customPalette?: CustomPalette
  title: string
  subtitle: string
  xlabel: string
  ylabel: string
  y2label: string
  fontSize: number
  titleSize: number
  lineWidth: number
  tickDirection: 'in' | 'out'
  majorTick: TickMode
  minorTick: TickMode
  minorTickSplit: 2 | 4 | 5
  axisTicks?: Partial<Record<AxisSide, AxisTickStyle>>
  axisLineWidth: number
  spines: AxisSpines
  showGrid: boolean
  showLegend: boolean
  legendPosition: 'top' | 'bottom' | 'right' | 'outside' | 'inside' | 'topRight' | 'topLeft'
  legendOrient?: 'horizontal' | 'vertical'
  legendItemGap?: number
  legendItemSize?: number
  legendBox?: boolean
  showLabels: boolean
  showDataLabels?: boolean
  showTitle?: boolean
  showXAxisName?: boolean
  showYAxisName?: boolean
  showXTicks?: boolean
  showYTicks?: boolean
  showSignificance?: boolean
  seriesLabels?: Record<string, string>
  hiddenSeries?: string[]
  seriesColors?: Record<string, string>
  linePreset?: LinePresetId
  lineDualAxis?: boolean
  seriesLineStyles?: Record<string, SeriesLineStyle>
  chartPreset?: string
  chartOptions?: ChartOptions
  seriesChartStyles?: Record<string, SeriesChartStyle>
  significanceLabels?: Record<string, string>
  dataLabelOverrides?: Record<string, string>
  widthCm: number
  heightCm: number
  fontFamily: string
  /** Display only; does not round sheet data or model values. */
  numberDecimals?: 'auto' | 0 | 1 | 2 | 3 | 4
  continuousColormap: 'YlGnBu' | 'Viridis' | 'RdBu' | 'PuOr'
  highlightCollinear: boolean
  errorType: 'SD' | 'SE'
  barWidthPct: number
  barBorderRadius: number
  symbolSize: number
  seriesOpacity: number
  barBorderWidth: number
}

export type ProjectSnapshot = {
  id: string
  name: string
  templateId: TemplateId
  sheet: Sheet
  paperStages: PaperStage[]
  style: FigureStyle
  updatedAt: number
}

export type CustomPalette = {
  id: string
  name: string
  colors: string[]
}
