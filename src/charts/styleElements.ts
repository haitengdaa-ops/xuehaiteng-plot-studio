import type { FigureStyle, Sheet, TemplateId } from '../types'
import { advancedModel, isAdvancedChart } from './advancedCharts'

function groupedNames(sheet: Sheet): string[] {
  const end = sheet.columns.at(-1) === '显著性' ? sheet.columns.length - 1 : sheet.columns.length
  const names: string[] = []
  for (let col = 1; col + 1 < end; col += 2) names.push(sheet.columns[col] || `系列${names.length + 1}`)
  return names.length ? names : ['对照组', '实验组']
}

function columnKeys(sheet: Sheet): string[] {
  return sheet.columns.slice(1).filter(Boolean)
}

export type StyleElementKind = 'line' | 'arrow' | 'marker' | 'band' | 'link' | 'contour' | 'guide' | 'bar'

export type StyleElement = {
  key: string
  name: string
  kind: StyleElementKind
  lines: boolean
  markers: boolean
  arrows: boolean
}

function element(key: string, kind: StyleElementKind, name = key): StyleElement {
  return {
    key,
    name,
    kind,
    lines: kind !== 'marker' && kind !== 'bar',
    markers: kind === 'marker' || kind === 'line' || kind === 'arrow',
    arrows: kind === 'arrow',
  }
}

function uniqueGroups(sheet: Sheet): string[] {
  const names: string[] = []
  for (const row of sheet.rows) {
    const name = (row[0] ?? '').trim()
    if (name && !names.includes(name)) names.push(name)
  }
  return names
}

function sankeyLinks(sheet: Sheet): StyleElement[] {
  const links: StyleElement[] = [element('流向连线', 'link', '全部连线')]
  for (const row of sheet.rows) {
    const source = (row[0] ?? '').trim()
    const target = (row[1] ?? '').trim()
    if (!source || !target) continue
    const key = `${source}→${target}`
    if (!links.some((item) => item.key === key)) links.push(element(key, 'link'))
  }
  return links
}

export function styleElements(templateId: TemplateId, sheet: Sheet, style: FigureStyle): StyleElement[] {
  if (isAdvancedChart(templateId)) {
    const model = advancedModel(templateId, sheet, style)
    const out: StyleElement[] = []
    for (const trace of model.traces) {
      const arrow = Boolean(trace.arrow)
      const kind: StyleElementKind = arrow ? 'arrow' : trace.kind === 'scatter' ? 'marker' : trace.kind === 'line' ? 'line' : 'bar'
      const item = element(trace.name, kind)
      if (trace.kind === 'polygon') item.lines = true
      out.push(item)
      if (trace.kind === 'scatter' && style.chartOptions?.scatterConnect) out.push(element(`${trace.name}连线`, 'line'))
      if (trace.kind === 'scatter' && style.chartOptions?.scatterFit) out.push(element(`${trace.name}拟合`, 'line'))
    }
    return out
  }

  if (templateId === 'multi-line-ci') {
    return sheet.columns.filter((_, index) => index > 0 && (index - 1) % 3 === 0).flatMap((key) => [element(key, 'line'), element(`${key}误差带`, 'band')])
  }
  if (templateId === 'grouped-bar-error') {
    return groupedNames(sheet).flatMap((name) => [element(name, 'bar'), element(`${name}误差`, 'line', `${name}误差`)])
  }
  if (templateId === 'radar') return sheet.columns.slice(1).filter(Boolean).map((key) => element(key, 'line'))
  if (templateId === 'sankey') return sankeyLinks(sheet)
  if (templateId === 'corr-heatmap') return [element('网格描边', 'guide')]
  if (templateId === 'e-critic-heatmap') return [element('分区界线', 'guide'), element('阶段分界', 'guide')]
  if (templateId === 'stage-mean-decay') {
    return [
      element('阶段最优模式 Emax', 'line'),
      element('阶段均值', 'line'),
      element('Ⅰ/Ⅱ级', 'guide'),
      element('Ⅱ/Ⅲ级', 'guide'),
      element('Ⅳ/Ⅴ级', 'guide'),
      element('T0 均值', 'guide'),
    ]
  }
  if (templateId === 'critic-weights') return ['CCP', 'TSC', 'CNI', 'ICP', 'INP'].map((key) => element(key, 'bar'))
  if (templateId === 'mc-winrate') return ['LD-100', 'CF', 'CP', 'LD-120', 'Sin-120', 'LD-80', 'Sin-80', 'Sin-100'].map((key) => element(key, 'bar'))
  if (templateId === 'bubble-regression') {
    const items = [element('样本', 'marker', '样本'), element('拟合线', 'line')]
    if (style.chartOptions?.scatterConnect) items.push(element('样本连线', 'line'))
    return items
  }
  if (templateId === 'parity-plot') {
    const key = sheet.columns[1] || '预测值'
    const items = [element(key, 'marker'), element('1:1 参考线', 'line')]
    if (style.chartOptions?.scatterConnect) items.push(element(`${key}连线`, 'line'))
    if (style.chartOptions?.scatterFit) items.push(element(`${key}拟合`, 'line'))
    return items
  }
  if (templateId === 'pareto') {
    return [element(sheet.columns[1] || '贡献量', 'bar'), element('累计贡献 (%)', 'line'), element('80% 参考线', 'guide')]
  }
  if (templateId === 'bar-line-dual') {
    return [element(sheet.columns[1] || '柱', 'bar'), element(sheet.columns[2] || '折线', 'line')]
  }
  if (templateId === 'stacked-bar-total') {
    return [...sheet.columns.slice(1).filter(Boolean).map((key) => element(key, 'bar')), element('完整合计', 'line')]
  }
  if (templateId === 'stacked-area') return sheet.columns.slice(1).filter(Boolean).map((key) => element(key, 'line'))
  if (templateId === 'observed-model') {
    const observed = sheet.columns[1] || '实验'
    const items = [element(observed, 'marker'), element(sheet.columns[2] || '模型', 'line')]
    if (style.chartOptions?.scatterConnect) items.push(element(`${observed}连线`, 'line'))
    if (style.chartOptions?.scatterFit) items.push(element(`${observed}拟合`, 'line'))
    return items
  }
  if (templateId === 'dual-axis') return sheet.columns.slice(1, 3).filter(Boolean).map((key) => element(key, 'line'))
  if (templateId === 'box-scatter') {
    return [element('箱线', 'line'), element('观测点', 'marker'), element('均值', 'marker')]
  }
  if (templateId === 'kde-hist') {
    return uniqueGroups(sheet).flatMap((name) => [element(`${name} 直方图`, 'bar'), element(`${name} 核密度`, 'line')])
  }
  if (templateId === 'contour-observations') {
    return [element('模型等高线', 'contour'), element('实验测点', 'marker')]
  }
  if (templateId === 'surface-observations') {
    return [element('模型曲面', 'contour'), element('实验测点', 'marker')]
  }
  if (templateId === 'surface-contour') return [element('等高线', 'contour')]
  if (templateId === 'surface-3d') return [element('等高线', 'contour')]
  if (templateId === 'spectral-waterfall-3d') return uniqueGroups(sheet).map((key) => element(key, 'line'))
  return columnKeys(sheet).map((key) => element(key, 'line'))
}

export function styleElementKeys(templateId: TemplateId, sheet: Sheet, style: FigureStyle): string[] {
  return styleElements(templateId, sheet, style).map((item) => item.key)
}
