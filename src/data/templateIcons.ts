import {
  Activity,
  Box,
  ChartScatter,
  GitBranch,
  Grid3x3,
  Hexagon,
  LineChart,
  Radar,
  Rows3,
  Sigma,
} from 'lucide-react'
import type { TemplateId } from '../types'

export const TEMPLATE_ICONS: Record<TemplateId, typeof Activity> = {
  'e-critic-heatmap': Grid3x3,
  'stage-mean-decay': LineChart,
  'critic-weights': Rows3,
  'mc-winrate': Sigma,
  'grouped-bar-error': Sigma,
  'multi-line-ci': LineChart,
  'dual-axis': Activity,
  'box-scatter': Box,
  'kde-hist': ChartScatter,
  'corr-heatmap': Grid3x3,
  'bubble-regression': ChartScatter,
  radar: Radar,
  sankey: GitBranch,
  'surface-3d': Hexagon,
}
