import { figureAxisTitles } from '../charts/figureContent'
import { isAxisTitle, stripPlotlyAxisTitles, withAxisObjects } from '../charts/axisTitles'
import { sheetToCsv } from '../data/csv'
import { matplotlibObjectCode, plotlyObjectCode } from './canvasObjectPython'
import { advancedModel, isAdvancedChart, layoutAdvancedModel } from '../charts/advancedCharts'
import { figureRenderSize } from '../charts/figureSizing'
import { buildSurfacePayload } from '../charts/buildOption'
import { isScientificPlotly, scientificPayload } from '../charts/scientificPlotly'
import { figureColors } from '../theme/palettes'
import {
  HEATMAP_ROW_ORDER,
  HEATMAP_STAGE_ORDER,
  MC_MODE_ORDER,
  WEIGHT_STAGE_ORDER,
} from '../data/paper'
import { alignedWeights, type EvaluationResult } from '../engine/evaluate'
import { isPaperTemplate, templateById } from '../data/templates'
import { elementStyle, targetFontSize, targetText, numberStyle, displayDecimals, formatDataNumber } from '../charts/elementStyles'
import { titleAnchor, titleContent, titleLines } from '../charts/titleLayout'
import { cartesianLayout, legendItemMetrics, resolvedLegendOrient, resolvedLegendPosition, setLayoutViewport } from '../charts/layout'
import { matplotlibFontSetup, matplotlibFontFamilies } from '../theme/fonts'
import { isCartesianTemplate, isDualAxisTemplate, normalizeStyle, allAxisTicks } from '../theme/presets'
import { lineSeriesKeys, lineUsesDualAxis, resolvedLineStyles } from '../charts/lineStyles'
import { groupedBarSeries, matplotlibHatch, resolvedChartExport, resolvedChartOptions, significanceColumn } from '../charts/chartStyles'
import type { ChartTextTarget, ElementTextStyle, FigureStyle, PaperStage, Sheet, TemplateId } from '../types'

export type PythonExportContext = {
  evaluation?: EvaluationResult
  winrate?: Record<string, Record<string, number>>
  sampleCount?: number
}

function header(style: FigureStyle): string {
  const major = style.majorTick === 'none' ? 'in' : style.majorTick
  return `#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""薛海腾绘图室导出的 Matplotlib / SciencePlots 复现代码。"""
import matplotlib.pyplot as plt
# Per-edge marks: opposing Matplotlib sides share a locator.
# Use the union of minor locations and display each side's own subset.
import numpy as _np
from matplotlib.lines import TICKUP, TICKDOWN, TICKLEFT, TICKRIGHT
from matplotlib.ticker import FixedLocator, NullLocator, ScalarFormatter, FormatStrFormatter, FuncFormatter
from matplotlib.category import StrCategoryLocator

def _edge_ticks(ax, cfg, spines, linewidth, sides=("bottom","top","left","right"), hide_x=False, hide_y=False, category_x=False, category_y=False):
    marks = {"bottom": (TICKUP,TICKDOWN), "top": (TICKDOWN,TICKUP), "left": (TICKRIGHT,TICKLEFT), "right": (TICKLEFT,TICKRIGHT)}
    for side in ("bottom","top","left","right"):
        ax.spines[side].set_visible(bool(spines[side] and side in sides))
        ax.spines[side].set_linewidth(linewidth)
    for axis, pair, hidden, categorical in ((ax.xaxis,("bottom","top"),hide_x,category_x),(ax.yaxis,("left","right"),hide_y,category_y)):
        active = {side: bool(spines[side] and side in sides and not hidden) for side in pair}
        major = _np.asarray(axis.get_majorticklocs(),dtype=float)
        positions = {}
        for side in pair:
            mode = cfg[side]["minor"]
            if not active[side] or mode == "none" or categorical or isinstance(axis.get_major_locator(),StrCategoryLocator):
                positions[side] = _np.array([])
                continue
            n = cfg[side]["split"]
            values=[]
            for a,b in zip(major[:-1],major[1:]):
                if _np.isfinite(a) and _np.isfinite(b) and b>a:
                    values.extend(a+(b-a)*_np.arange(1,n)/n)
            positions[side]=_np.unique(values)
        # A twin axes' invisible shared x-axis must not reset the primary locator.
        if not any(side in sides for side in pair):
            continue
        union=_np.unique(_np.concatenate([positions[side] for side in pair]))
        axis.set_minor_locator(FixedLocator(union) if len(union) else NullLocator())
        for which, locs, ticks, size in (("major",axis.get_majorticklocs(),axis.get_major_ticks(),4),("minor",axis.get_minorticklocs(),axis.get_minor_ticks(),2.4)):
            for value,tick in zip(locs,ticks):
                for i,side in enumerate(pair):
                    line=tick.tick1line if i==0 else tick.tick2line
                    mode=cfg[side][which]
                    visible=active[side] and mode!="none" and (which=="major" or _np.any(_np.isclose(positions[side],value,rtol=1e-9,atol=1e-12)))
                    line.set_visible(bool(visible))
                    line.set_marker(marks[side][0 if mode=="in" else 1])
                    line.set_markersize(size)

def _format_numeric_axes(fig, x_fmt, y_fmt, data_fmt):
    for ax in fig.axes:
        for axis, fmt in ((ax.xaxis, x_fmt), (ax.yaxis, y_fmt)):
            if getattr(ax, "_colorbar", None) is not None:
                fmt = data_fmt
            if fmt is not None and isinstance(axis.get_major_formatter(), ScalarFormatter):
                axis.set_major_formatter(fmt)
        if hasattr(ax, "zaxis") and y_fmt is not None and isinstance(ax.zaxis.get_major_formatter(), ScalarFormatter):
            ax.zaxis.set_major_formatter(y_fmt)

plt.rcParams.update({
    "axes.linewidth": ${style.axisLineWidth},
    "xtick.direction": ${JSON.stringify(major)},
    "ytick.direction": ${JSON.stringify(major)},
    "axes.unicode_minus": False,
    "figure.dpi": 300,
    "savefig.dpi": 300,
})
${matplotlibFontSetup(style)}
`
}

function axisFrameCode(style: FigureStyle, axes: string[] = ['ax']): string {
  const config=JSON.stringify(JSON.stringify(allAxisTicks(style)))
  const spines=JSON.stringify(JSON.stringify(style.spines))
  const lines=['import json']
  axes.forEach((axis,i)=>{
    const sides=axes.length===1?'("bottom","top","left","right")':i===0?'("bottom","top","left")':'("right",)'
    lines.push(`_edge_ticks(${axis}, json.loads(${config}), json.loads(${spines}), ${style.axisLineWidth}, sides=${sides})`)
  })
  return lines.join('\n')
}

function pyList(values: Array<string | number>): string {
  return `[${values.map((value) => (typeof value === 'number' ? String(value) : JSON.stringify(value))).join(', ')}]`
}

function graphicDefaults(style: FigureStyle): string {
  const width = (style.barWidthPct / 100).toFixed(2)
  const alpha = (style.seriesOpacity / 100).toFixed(2)
  return `bar_width = ${width}
line_width = ${style.lineWidth}
marker_size = ${style.symbolSize}
series_alpha = ${alpha}
bar_edge = ${style.barBorderWidth}
bar_radius = ${style.barBorderRadius}`
}

function mplFontName(fontFamily?: string): string[] | null {
  return fontFamily ? matplotlibFontFamilies(fontFamily) : null
}

function textProps(style: FigureStyle, target: ChartTextTarget, fallbackSize: number): string {
  const own = elementStyle(style, target)
  const parts = [`fontsize=${targetFontSize(style, target, fallbackSize)}`]
  if (own.fontWeight) parts.push(`fontweight=${JSON.stringify(own.fontWeight)}`)
  if (own.fontStyle) parts.push(`fontstyle=${JSON.stringify(own.fontStyle)}`)
  if (own.color) parts.push(`color=${JSON.stringify(own.color)}`)
  const family = mplFontName(own.fontFamily)
  if (family) parts.push(`fontfamily=${JSON.stringify(family)}`)
  return parts.join(', ')
}

function numberFormatterCode(name: string, own: ElementTextStyle): string {
  const kind = own.numberFormat ?? 'auto'
  const digits = own.decimals === undefined || own.decimals === 'auto' ? undefined : own.decimals
  if (kind === 'auto' && digits === undefined) return ''
  if (kind === 'fixed' || (kind === 'auto' && digits !== undefined)) {
    return `${name} = FormatStrFormatter("%.${digits ?? 2}f")`
  }
  const precision = digits ?? 2
  if (kind === 'scientific') {
    return `${name} = FuncFormatter(lambda value, _pos: f"{value:.${precision}e}".replace("e+0", "e+").replace("e-0", "e-").replace("e+", "e+"))`
  }
  if (kind === 'percent') {
    return `${name} = FuncFormatter(lambda value, _pos: f"{value:.${precision}f}%")`
  }
  return `${name} = FuncFormatter(lambda value, _pos: f"{value:,.${digits ?? 2}f}")`
}

function numericAxesCode(style:FigureStyle):string {
  const targets=['xAxisTicks','yAxisTicks','dataLabels'] as const
  const names=['_default_xfmt','_default_yfmt','_default_datafmt']
  const definitions=targets.map((target,i)=>numberFormatterCode(names[i],numberStyle(style,target))||names[i]+' = None')
  return definitions.join('\n')+'\n_format_numeric_axes(fig, '+names.join(', ')+')'
}

function tickLabelCode(axis: string, which: 'x' | 'y', style: FigureStyle, target: 'xAxisTicks' | 'yAxisTicks'): string {
  const own = elementStyle(style, target)
  const lines = [
    `for _label in ${axis}.get_${which}ticklabels():`,
    `    _label.set_fontsize(${targetFontSize(style, target, style.fontSize)})`,
  ]
  if (own.fontWeight) lines.push(`    _label.set_fontweight(${JSON.stringify(own.fontWeight)})`)
  if (own.fontStyle) lines.push(`    _label.set_fontstyle(${JSON.stringify(own.fontStyle)})`)
  if (own.color) lines.push(`    _label.set_color(${JSON.stringify(own.color)})`)
  const family = mplFontName(own.fontFamily)
  if (family) lines.push(`    _label.set_fontfamily(${JSON.stringify(family)})`)
  if (own.rotate !== undefined) lines.push(`    _label.set_rotation(${own.rotate})`)
  return lines.join('\n')
}

function xAxisIsNumeric(templateId: TemplateId): boolean {
  return templateId === 'observed-model' || templateId === 'stacked-area' || templateId === 'parity-plot' || templateId === 'multi-line-ci' || templateId === 'dual-axis' || templateId === 'kde-hist' || templateId === 'bubble-regression' || templateId === 'surface-3d'
}

function yAxisIsNumeric(templateId: TemplateId): boolean {
  return templateId !== 'e-critic-heatmap' && templateId !== 'corr-heatmap' && templateId !== 'radar' && templateId !== 'sankey'
}

// Default axis titles stay as Matplotlib labels so two-decimal ticks and the
// legend can be fitted. A title the user moved keeps its paper position.
function pythonCanvasStyle(style: FigureStyle): FigureStyle {
  const overrides = style.axisTitleOverrides ?? {}
  return {
    ...style,
    canvasObjects: (style.canvasObjects ?? []).filter((object) => {
      if (!isAxisTitle(object.id)) return true
      const moved = overrides[object.id]
      return Boolean(moved && (moved.x !== undefined || moved.y !== undefined || moved.rotation !== undefined || moved.fontSize !== undefined))
    }),
  }
}

function pythonHasCanvas(style: FigureStyle): boolean {
  return Boolean(pythonCanvasStyle(style).canvasObjects?.some((object) => object.visible))
}

function pythonLayoutCode(style: FigureStyle, legendItems = 3, rightAxis = false): string {
  if (pythonHasCanvas(style)) {
    return `fig.tight_layout()\n${marginCode(style, legendItems, rightAxis)}\n${placementCode(style)}\n${matplotlibObjectCode(pythonCanvasStyle(style))}`
  }
  // fig.text titles sit on the axes after tight_layout. Keep the Matplotlib
  // title unless the user dragged it to a paper position.
  return `${placementCode(style, 'ax', !titleAnchor(style))}\nfig.tight_layout()`
}

function marginCode(style: FigureStyle, legendItems = 3, rightAxis = false): string {
  const width = 1120
  const height = Math.max(640, Math.round(width * (style.heightCm / Math.max(style.widthCm, 0.1))))
  setLayoutViewport(width, height)
  const layout = cartesianLayout(style, { legendItems, rightAxis })
  const left = (layout.grid.left / width).toFixed(3)
  const right = (1 - layout.grid.right / width).toFixed(3)
  const top = (1 - layout.grid.top / height).toFixed(3)
  const bottom = (layout.grid.bottom / height).toFixed(3)
  return `fig.subplots_adjust(left=${left}, right=${right}, top=${top}, bottom=${bottom})`
}

// Position the title in figure coordinates, matching the stored paper anchor.
function figureTitleCode(style: FigureStyle, fallbackSubtitle=''): string {
  if(style.showTitle===false)return ''
  const text=titleLines(titleContent(style),style), subtitle=titleLines(style.subtitle||fallbackSubtitle,style)
  if(!text&&!subtitle)return ''
  const anchor=titleAnchor(style)
  const x=anchor?anchor.leftPct/100:.5, y=anchor?1-anchor.topPct/100:.99
  return `fig.text(${x}, ${y}, ${JSON.stringify(text+(subtitle?'\n'+subtitle:''))}, ha=${JSON.stringify(anchor?'left':'center')}, va="top", ${textProps(style,'title',style.titleSize)})`
}
function placementCode(style: FigureStyle, axis = 'ax', keepNativeTitle = false): string {
  const lines: string[] = keepNativeTitle ? [] : [`${axis}.set_title("")`,figureTitleCode(style)]
  if (style.showLegend) {
    const orient = resolvedLegendOrient(style)
    const metrics = legendItemMetrics(style)
    const position = resolvedLegendPosition(style)
    const rename = style.seriesLabels ?? {}
    const legend = elementStyle(style, 'legend')
    const handle = Math.max(0.8, metrics.itemWidth / 8)
    const gap = Math.max(0.4, metrics.itemGap / 10)
    lines.push(`_handles, _labels = ${axis}.get_legend_handles_labels()`)
    lines.push('try:')
    lines.push('    _handles2, _labels2 = ax2.get_legend_handles_labels()')
    lines.push('    _handles = list(_handles) + list(_handles2)')
    lines.push('    _labels = list(_labels) + list(_labels2)')
    lines.push('except NameError:')
    lines.push('    pass')
    if (Object.keys(rename).length) {
      lines.push(`_rename = ${JSON.stringify(rename)}`)
      lines.push('_labels = [_rename.get(_label, _label) for _label in _labels]')
    }
    lines.push('if _handles:')
    lines.push(`    _legend_kw = dict(frameon=${style.legendBox ? 'True' : 'False'}, ncol=${orient === 'vertical' ? '1' : 'max(1, len(_handles))'}, handlelength=${handle.toFixed(2)}, handleheight=${Math.max(0.6, metrics.itemHeight / 8).toFixed(2)}, columnspacing=${gap.toFixed(2)}, labelspacing=${gap.toFixed(2)}, borderpad=${style.legendBox ? '0.6' : '0.4'})`)
    if (style.legendBox) {
      lines.push('    _legend_kw.update(fancybox=False, edgecolor="#333333", facecolor="#ffffff", framealpha=1.0)')
    }
    if (style.legendDrag) {
      const x = (style.legendDrag.leftPct / 100).toFixed(3)
      const y = (1 - style.legendDrag.topPct / 100).toFixed(3)
      lines.push(`    ${axis}.legend(_handles, _labels, loc="upper left", bbox_to_anchor=(${x}, ${y}), bbox_transform=fig.transFigure, **_legend_kw)`)
    } else if (position === 'top') {
      lines.push(`    ${axis}.legend(_handles, _labels, loc="lower center", bbox_to_anchor=(0.5, 1.02), bbox_transform=${axis}.transAxes, **_legend_kw)`)
    } else if (position === 'right') {
      lines.push(`    ${axis}.legend(_handles, _labels, loc="center left", bbox_to_anchor=(1.02, 0.5), bbox_transform=${axis}.transAxes, **_legend_kw)`)
    } else if (position === 'topRight') {
      lines.push(`    ${axis}.legend(_handles, _labels, loc="upper right", **_legend_kw)`)
    } else if (position === 'topLeft') {
      lines.push(`    ${axis}.legend(_handles, _labels, loc="upper left", **_legend_kw)`)
    } else {
      lines.push(`    ${axis}.legend(_handles, _labels, loc="upper center", bbox_to_anchor=(0.5, -0.18), bbox_transform=${axis}.transAxes, **_legend_kw)`)
    }
    lines.push(`    _legend = ${axis}.get_legend()`)
    lines.push('    if _legend is not None:')
    lines.push('        for _text in _legend.get_texts():')
    lines.push(`            _text.set_fontsize(${targetFontSize(style, 'legend', style.fontSize)})`)
    if (legend.fontWeight) lines.push(`            _text.set_fontweight(${JSON.stringify(legend.fontWeight)})`)
    if (legend.fontStyle) lines.push(`            _text.set_fontstyle(${JSON.stringify(legend.fontStyle)})`)
    if (legend.color) lines.push(`            _text.set_color(${JSON.stringify(legend.color)})`)
    const family = mplFontName(legend.fontFamily)
    if (family) lines.push(`            _text.set_fontfamily(${JSON.stringify(family)})`)
  }
  return lines.join('\n')
}

function elementStyleCode(style: FigureStyle, templateId: TemplateId, axes: string[] = ['ax']): string {
  const axis = axes[0] ?? 'ax'
  const title = style.showTitle === false ? '' : titleLines(titleContent(style),style)
  const xlabel = style.showXAxisName === false ? '' : targetText(style, 'xAxisName', style.xlabel)
  const ylabel = style.showYAxisName === false ? '' : targetText(style, 'yAxisName', style.ylabel)
  const xTicks = numberStyle(style, 'xAxisTicks')
  const yTicks = numberStyle(style, 'yAxisTicks')
  const legend = elementStyle(style, 'legend')
  const lines = [
    'from matplotlib.ticker import FormatStrFormatter, FuncFormatter',
    `${axis}.set_title(${JSON.stringify(title)}, ${textProps(style, 'title', style.titleSize)})`,
  ]
  if (isCartesianTemplate(templateId) || templateId === 'surface-3d') {
    lines.push(`${axis}.set_xlabel(${JSON.stringify(xlabel)}, ${textProps(style, 'xAxisName', style.fontSize + 1)})`)
    lines.push(`${axis}.set_ylabel(${JSON.stringify(ylabel)}, ${textProps(style, 'yAxisName', style.fontSize + 1)})`)
    lines.push(tickLabelCode(axis, 'x', style, 'xAxisTicks'))
    lines.push(tickLabelCode(axis, 'y', style, 'yAxisTicks'))
    if (style.showXTicks === false) lines.push(`${axis}.tick_params(axis="x", labelbottom=False, bottom=False)`)
    if (style.showYTicks === false) lines.push(`${axis}.tick_params(axis="y", labelleft=False, left=False)`)
    if (xAxisIsNumeric(templateId)) {
      const formatter = numberFormatterCode('_xfmt', xTicks)
      if (formatter) lines.push(formatter, `${axis}.xaxis.set_major_formatter(_xfmt)`)
    }
    if (yAxisIsNumeric(templateId)) {
      const formatter = numberFormatterCode('_yfmt', yTicks)
      if (formatter) lines.push(formatter, `${axis}.yaxis.set_major_formatter(_yfmt)`)
    }
  }
  if (axes[1]) {
    lines.push(tickLabelCode(axes[1], 'y', style, 'yAxisTicks'))
    if (yAxisIsNumeric(templateId)) {
      const formatter = numberFormatterCode('_y2fmt', yTicks)
      if (formatter) lines.push(formatter, `${axes[1]}.yaxis.set_major_formatter(_y2fmt)`)
    }
  }
  if (!style.showLegend) {
    lines.push(`_legend = ${axis}.get_legend()`)
    lines.push('if _legend is not None:')
    lines.push('    _legend.remove()')
  } else if (templateId !== 'e-critic-heatmap') {
    const rename = style.seriesLabels ?? {}
    if (Object.keys(rename).length) {
      lines.push(`_handles, _labels = ${axis}.get_legend_handles_labels()`)
      lines.push(`_rename = ${JSON.stringify(rename)}`)
      lines.push('if _handles:')
      lines.push(`    ${axis}.legend(_handles, [_rename.get(_label, _label) for _label in _labels], frameon=False)`)
    }
    lines.push(`_legend = ${axis}.get_legend()`)
    lines.push('if _legend is not None:')
    lines.push(`    for _text in _legend.get_texts():`)
    lines.push(`        _text.set_fontsize(${targetFontSize(style, 'legend', style.fontSize)})`)
    if (legend.fontWeight) lines.push(`        _text.set_fontweight(${JSON.stringify(legend.fontWeight)})`)
    if (legend.fontStyle) lines.push(`        _text.set_fontstyle(${JSON.stringify(legend.fontStyle)})`)
    if (legend.color) lines.push(`        _text.set_color(${JSON.stringify(legend.color)})`)
    const family = mplFontName(legend.fontFamily)
    if (family) lines.push(`        _text.set_fontfamily(${JSON.stringify(family)})`)
  }
  const dataLabels = elementStyle(style, 'dataLabels')
  if (style.showLabels && (dataLabels.fontSize || dataLabels.color || dataLabels.fontWeight || dataLabels.fontStyle || dataLabels.fontFamily)) {
    lines.push(`for _text in ${axis}.texts:`)
    lines.push(`    _text.set_fontsize(${targetFontSize(style, 'dataLabels', style.fontSize)})`)
    if (dataLabels.color) lines.push(`    _text.set_color(${JSON.stringify(dataLabels.color)})`)
    if (dataLabels.fontWeight) lines.push(`    _text.set_fontweight(${JSON.stringify(dataLabels.fontWeight)})`)
    if (dataLabels.fontStyle) lines.push(`    _text.set_fontstyle(${JSON.stringify(dataLabels.fontStyle)})`)
  }
  return lines.join('\n')
}

function paperHeatmapCode(evaluation: EvaluationResult, stages: PaperStage[], style: FigureStyle): string {
  const stageMap = new Map(evaluation.stages.map((stage) => [stage.id, stage]))
  const gradeMap = new Map(evaluation.stages.map((stage, index) => [stage.id, evaluation.grades[index]]))
  const matrix = HEATMAP_ROW_ORDER.map((mode) =>
    HEATMAP_STAGE_ORDER.map((stageId) => {
      const stage = stageMap.get(stageId)
      const modeIndex = stage?.modes.indexOf(mode) ?? -1
      return (stage?.e[modeIndex] ?? 0)
    }),
  )
  const grades = HEATMAP_ROW_ORDER.map((mode) =>
    HEATMAP_STAGE_ORDER.map((stageId) => {
      const stage = stageMap.get(stageId)
      const modeIndex = stage?.modes.indexOf(mode) ?? -1
      return gradeMap.get(stageId)?.[modeIndex] ?? ''
    }),
  )
  const xLabels = HEATMAP_STAGE_ORDER.map((id) => stages.find((stage) => stage.id === id)?.shortLabel.replace('\n', ' ') ?? id)
  return `${header(style)}
import numpy as np

modes = ${pyList([...HEATMAP_ROW_ORDER])}
stages = ${pyList(xLabels)}
E = np.array(${JSON.stringify(matrix)})
grades = ${JSON.stringify(grades)}

fig, ax = plt.subplots(figsize=(${(style.widthCm / 2.54).toFixed(2)}, ${(style.heightCm / 2.54).toFixed(2)}))
${graphicDefaults(style)}
im = ax.imshow(E, cmap=${JSON.stringify(style.continuousColormap === 'Viridis' ? 'viridis' : 'YlGnBu')}, vmin=0, vmax=0.75, aspect="auto", alpha=series_alpha)
if ${resolvedChartOptions(style).heatLabels ? 'True' : 'False'}:
    for i in range(E.shape[0]):
        for j in range(E.shape[1]):
            color = "white" if E[i, j] >= 0.44 else "#1A1A1A"
            ax.text(j, i, f"{E[i, j]:.${displayDecimals(style)}f}\\n({grades[i][j]})", ha="center", va="center", color=color, fontsize=${Math.max(8, style.fontSize - 1)})
ax.axvline(1.5, color=${JSON.stringify(style.seriesChartStyles?.['分区界线']?.color || '#D95F02')}, linestyle=${JSON.stringify(style.seriesChartStyles?.['分区界线']?.lineType === 'dotted' ? ':' : style.seriesChartStyles?.['分区界线']?.lineType === 'dashdot' ? '-.' : style.seriesChartStyles?.['分区界线']?.lineType === 'solid' ? '-' : '--')}, linewidth=${style.seriesChartStyles?.['分区界线']?.lineWidth ?? 1.6})
ax.axvline(3.5, color=${JSON.stringify(style.seriesChartStyles?.['阶段分界']?.color || '#4D4D4D')}, linestyle=${JSON.stringify(style.seriesChartStyles?.['阶段分界']?.lineType === 'dashed' ? '--' : style.seriesChartStyles?.['阶段分界']?.lineType === 'dotted' ? ':' : '-')}, linewidth=${style.seriesChartStyles?.['阶段分界']?.lineWidth ?? 1.4})
ax.set_xticks(range(len(stages)), stages)
ax.set_yticks(range(len(modes)), modes)
ax.set_title(${JSON.stringify(style.title || '跨阶段统一综合指数 E 与 Fisher-Jenks 分级')}, pad=28)
ax.text(0.5, 1.02, "盈利高效区 (GPR > 0)", transform=ax.get_xaxis_transform(), ha="center", va="bottom", color="#1B7837")
ax.text(2.5, 1.02, "亏损低效区 (GPR ≤ 0)", transform=ax.get_xaxis_transform(), ha="center", va="bottom", color="#B2182B")
ax.text(4.0, 1.02, "全周期对照", transform=ax.get_xaxis_transform(), ha="center", va="bottom", color="#4D4D4D")
fig.colorbar(im, ax=ax, fraction=0.046, pad=0.04)
${axisFrameCode(style)}
${elementStyleCode(style, 'e-critic-heatmap')}
ax.set_title(ax.get_title(), pad=28, fontsize=${style.titleSize})
${numericAxesCode(style)}
${pythonLayoutCode(style, 3)}
# Zone captions sit above the axes and are not part of tight_layout.
fig.subplots_adjust(top=min(0.78, fig.subplotpars.top))
fig.savefig("e-critic-heatmap.png", dpi=300, bbox_inches=${pythonHasCanvas(style)?'None':'"tight"'})
fig.savefig("e-critic-heatmap.svg", bbox_inches=${pythonHasCanvas(style)?'None':'"tight"'})
plt.show()
`
}

function paperDecayCode(evaluation: EvaluationResult, stages: PaperStage[], style: FigureStyle): string {
  const ids = ['S1', 'S2', 'S3', 'S4']
  const xLabels = ids.map((id) => stages.find((stage) => stage.id === id)?.shortLabel.replace('\n', ' ') ?? id)
  return `${header(style)}
stages = ${pyList(xLabels)}
means = ${pyList(evaluation.stageMeans)}
emax = ${pyList(evaluation.stageMax)}

fig, ax = plt.subplots(figsize=(${(style.widthCm / 2.54).toFixed(2)}, ${(style.heightCm / 2.54).toFixed(2)}))
ax.axvspan(0.5, 2.5, color="#FDE0C2", alpha=0.55, zorder=0)
${graphicDefaults(style)}
ax.plot(stages, emax, marker="s", linestyle="--", color="#2B8CBE", linewidth=line_width, markersize=marker_size, alpha=series_alpha, label="阶段最优模式 Emax")
ax.plot(stages, means, marker="o", color="#084081", linewidth=line_width, markersize=marker_size, alpha=series_alpha, label="阶段均值")
ax.axhline(${evaluation.tProfitHigh}, color=${JSON.stringify(style.seriesChartStyles?.['Ⅰ/Ⅱ级']?.color || '#1B7837')}, linestyle=${JSON.stringify(style.seriesChartStyles?.['Ⅰ/Ⅱ级']?.lineType === 'dashed' ? '--' : style.seriesChartStyles?.['Ⅰ/Ⅱ级']?.lineType === 'solid' ? '-' : ':')}, linewidth=${style.seriesChartStyles?.['Ⅰ/Ⅱ级']?.lineWidth ?? 1.15}, label=${JSON.stringify(`Ⅰ/Ⅱ级 (${formatDataNumber(evaluation.tProfitHigh,style)})`)})
ax.axhline(${evaluation.tProfitLow}, color=${JSON.stringify(style.seriesChartStyles?.['Ⅱ/Ⅲ级']?.color || '#D95F02')}, linestyle=${JSON.stringify(style.seriesChartStyles?.['Ⅱ/Ⅲ级']?.lineType === 'dotted' ? ':' : style.seriesChartStyles?.['Ⅱ/Ⅲ级']?.lineType === 'solid' ? '-' : '--')}, linewidth=${style.seriesChartStyles?.['Ⅱ/Ⅲ级']?.lineWidth ?? 1.1}, label=${JSON.stringify(`Ⅱ/Ⅲ级 (${formatDataNumber(evaluation.tProfitLow,style)})`)})
ax.axhline(${evaluation.tLoss}, color=${JSON.stringify(style.seriesChartStyles?.['Ⅳ/Ⅴ级']?.color || '#B2182B')}, linestyle=${JSON.stringify(style.seriesChartStyles?.['Ⅳ/Ⅴ级']?.lineType === 'dotted' ? ':' : style.seriesChartStyles?.['Ⅳ/Ⅴ级']?.lineType === 'solid' ? '-' : '--')}, linewidth=${style.seriesChartStyles?.['Ⅳ/Ⅴ级']?.lineWidth ?? 1.1}, label=${JSON.stringify(`Ⅳ/Ⅴ级 (${formatDataNumber(evaluation.tLoss,style)})`)})
ax.axhline(${evaluation.t0Mean}, color=${JSON.stringify(style.seriesChartStyles?.['T0 均值']?.color || '#636363')}, linestyle=${JSON.stringify(style.seriesChartStyles?.['T0 均值']?.lineType === 'dashed' ? '--' : style.seriesChartStyles?.['T0 均值']?.lineType === 'solid' ? '-' : ':')}, linewidth=${style.seriesChartStyles?.['T0 均值']?.lineWidth ?? 1}, label=${JSON.stringify(`T0 均值 (${formatDataNumber(evaluation.t0Mean,style)})`)})
ax.set_ylim(0, 0.9)
ax.set_yticks([0, 0.15, 0.30, 0.45, 0.60, 0.75, 0.90])
ax.set_ylabel(${JSON.stringify(style.ylabel || '综合评价指数 E')})
ax.set_title(${JSON.stringify(style.title || '阶段均值衰减与最优停注窗口')})
ax.legend(frameon=False)
${style.showGrid ? 'ax.grid(True, linestyle=":", alpha=0.45)' : 'ax.grid(False)'}
${axisFrameCode(style)}
${elementStyleCode(style, 'stage-mean-decay')}
${numericAxesCode(style)}
${pythonLayoutCode(style, 2)}
fig.savefig("stage-mean-decay.png", dpi=300, bbox_inches=${pythonHasCanvas(style)?'None':'"tight"'})
fig.savefig("stage-mean-decay.svg", bbox_inches=${pythonHasCanvas(style)?'None':'"tight"'})
plt.show()
`
}

function paperWeightCode(evaluation: EvaluationResult, style: FigureStyle): string {
  const indicators = ['CCP', 'TSC', 'CNI', 'ICP', 'INP']
  const labels = WEIGHT_STAGE_ORDER.map((id) => {
    const stage = evaluation.stages.find((item) => item.id === id)
    const short = stage?.label.match(/\((.+)\)/)?.[1] ?? ''
    return short ? `${id} ${short}` : id
  })
  const series = Object.fromEntries(
    indicators.map((name) => [
      name,
      WEIGHT_STAGE_ORDER.map((id) => {
        const stage = evaluation.stages.find((item) => item.id === id)
        const aligned = stage ? alignedWeights(stage).find((item) => item.name === name) : undefined
        return (aligned?.value ?? 0) * 100
      }),
    ]),
  )
  return `${header(style)}
import numpy as np

stages = ${pyList(labels)}
weights = ${JSON.stringify(series)}
colors = {"CCP": "#1F4E79", "TSC": "#2E8B57", "CNI": "#E69F00", "ICP": "#D55E00", "INP": "#7570B3"}

fig, ax = plt.subplots(figsize=(${(style.widthCm / 2.54).toFixed(2)}, ${(style.heightCm / 2.54).toFixed(2)}))
${graphicDefaults(style)}
bottom = np.zeros(len(stages))
for name, values in weights.items():
    ax.bar(stages, values, bottom=bottom, color=colors[name], label=name, width=bar_width, alpha=series_alpha, linewidth=bar_edge, edgecolor="#1A1A1A", hatch=${JSON.stringify(matplotlibHatch(resolvedChartOptions(style).hatch))})
    bottom += np.array(values)
ax.set_ylim(0, 100)
ax.set_ylabel(${JSON.stringify(style.ylabel || '改进 CRITIC 客观权重 (%)')})
ax.set_title(${JSON.stringify(style.title || '各阶段改进 CRITIC 客观权重分布')})
ax.legend(frameon=False, ncol=5)
${axisFrameCode(style)}
${elementStyleCode(style, 'critic-weights')}
${numericAxesCode(style)}
${pythonLayoutCode(style, 5)}
fig.savefig("critic-weights.png", dpi=300, bbox_inches=${pythonHasCanvas(style)?'None':'"tight"'})
fig.savefig("critic-weights.svg", bbox_inches=${pythonHasCanvas(style)?'None':'"tight"'})
plt.show()
`
}

function paperWinrateCode(
  winrate: Record<string, Record<string, number>>,
  evaluation: EvaluationResult,
  style: FigureStyle,
  sampleCount: number,
): string {
  const labels = WEIGHT_STAGE_ORDER.map((id) => {
    const stage = evaluation.stages.find((item) => item.id === id)
    const short = stage?.label.match(/\((.+)\)/)?.[1] ?? ''
    return short ? `${id} ${short}` : id
  })
  const series = Object.fromEntries(
    MC_MODE_ORDER.map((mode) => [mode, WEIGHT_STAGE_ORDER.map((id) => (winrate[id]?.[mode] ?? 0))]),
  )
  return `${header(style)}
import numpy as np

stages = ${pyList(labels)}
winrate = ${JSON.stringify(series)}
colors = {
    "LD-100": "#08519C", "CF": "#31A354", "CP": "#E6550D", "LD-120": "#756BB1",
    "Sin-120": "#17BECF", "LD-80": "#FD8D3C", "Sin-80": "#BDBDBD", "Sin-100": "#969696",
}

fig, ax = plt.subplots(figsize=(${(style.widthCm / 2.54).toFixed(2)}, ${(style.heightCm / 2.54).toFixed(2)}))
${graphicDefaults(style)}
bottom = np.zeros(len(stages))
for name, values in winrate.items():
    ax.bar(stages, values, bottom=bottom, color=colors[name], label=name, width=bar_width, alpha=series_alpha, linewidth=bar_edge, edgecolor="#1A1A1A", hatch=${JSON.stringify(matplotlibHatch(resolvedChartOptions(style).hatch))})
    bottom += np.array(values)
ax.set_ylim(0, 100)
ax.set_ylabel(${JSON.stringify(style.y2label || '全局最优胜率 Popt (%)')})
ax.set_title(${JSON.stringify(style.title || `${sampleCount.toLocaleString('zh-CN')} 次蒙特卡洛全局胜率`)})
ax.legend(frameon=False, ncol=4)
${axisFrameCode(style)}
${elementStyleCode(style, 'mc-winrate')}
${numericAxesCode(style)}
${pythonLayoutCode(style, 8)}
fig.savefig("mc-winrate.png", dpi=300, bbox_inches=${pythonHasCanvas(style)?'None':'"tight"'})
fig.savefig("mc-winrate.svg", bbox_inches=${pythonHasCanvas(style)?'None':'"tight"'})
plt.show()
`
}

export function buildPythonCode(
  templateId: TemplateId,
  sheet: Sheet,
  rawStyle: FigureStyle,
  stages: PaperStage[],
  context: PythonExportContext = {},
): string {
  const normalized=normalizeStyle(rawStyle)
  const titles=(!isPaperTemplate(templateId)||context.evaluation)?figureAxisTitles(templateId,sheet,normalized,{...context,stages}):[]
  const style=withAxisObjects(normalized,titles)
  const meta = templateById(templateId)
  if (isPaperTemplate(templateId)) {
    const evaluation = context.evaluation
    if (!evaluation) {
      return `${header(style)}\nprint("缺少当前评价结果，请在工作台重新导出。")\n`
    }
    if (templateId === 'e-critic-heatmap') return paperHeatmapCode(evaluation, stages, style)
    if (templateId === 'stage-mean-decay') return paperDecayCode(evaluation, stages, style)
    if (templateId === 'critic-weights') return paperWeightCode(evaluation, style)
    return paperWinrateCode(context.winrate ?? {}, evaluation, style, context.sampleCount ?? 20000)
  }

  if (isScientificPlotly(templateId) || templateId==='surface-3d' || templateId==='surface-contour') {
    const payload=stripPlotlyAxisTitles(isScientificPlotly(templateId)?scientificPayload(templateId,sheet,style):buildSurfacePayload(sheet,style,templateId==='surface-contour'))
    const size=figureRenderSize(style)
    const scale=style.widthCm/2.54*300/size.width
    return `# -*- coding: utf-8 -*-
# pip install plotly kaleido  (Kaleido may require Chrome)
import json
import plotly.graph_objects as go
payload = json.loads(${JSON.stringify(JSON.stringify(payload))})
fig = go.Figure(data=payload["data"], layout=payload["layout"])
fig.update_layout(width=${size.width}, height=${size.height}, autosize=False)
${plotlyObjectCode(style)}
fig.write_html("${templateId}.html")
# WebGL traces are rasterized within vector exports.
# fig.write_image("${templateId}.png", scale=${scale})
# fig.write_image("${templateId}.svg")
fig.show()
`
  }
  if (isAdvancedChart(templateId)) return advancedPython(templateId, sheet, style)
  const csv = sheetToCsv(sheet).replace(/\r/g, '')
  return `${header(style)}
import io
import pandas as pd

DATA = ${JSON.stringify(csv)}
df = pd.read_csv(io.StringIO(DATA))
${graphicDefaults(style)}
${chartStylePrelude(templateId, sheet, style)}

fig, ax = plt.subplots(figsize=(${(style.widthCm / 2.54).toFixed(2)}, ${(style.heightCm / 2.54).toFixed(2)}))
ax.set_title(${JSON.stringify(style.title || meta.name)})
ax.set_xlabel(${JSON.stringify(style.xlabel)})
ax.set_ylabel(${JSON.stringify(style.ylabel)})
${style.showGrid ? 'ax.grid(True, linestyle=":", alpha=0.45)' : 'ax.grid(False)'}

# 模板：${meta.name}
# 请按列名绘制。以下给出与当前模板对应的最小可运行示例。
${plotBody(templateId, style, sheet)}
${isCartesianTemplate(templateId) ? axisFrameCode(style, pythonDualAxis(templateId, style) ? ['ax', 'ax2'] : ['ax']) : '# 当前图型无二维直角坐标轴'}
${elementStyleCode(style, templateId, pythonDualAxis(templateId, style) ? ['ax', 'ax2'] : ['ax'])}

${numericAxesCode(style)}
${isCartesianTemplate(templateId) ? pythonLayoutCode(style, templateId === 'grouped-bar-error' ? 2 : 4, pythonDualAxis(templateId, style)) : `${placementCode(style, 'ax', !pythonHasCanvas(style) && !titleAnchor(style))}\n${matplotlibObjectCode(pythonCanvasStyle(style))}\nfig.tight_layout()`}
fig.savefig("${templateId}.png", dpi=300, bbox_inches=${pythonHasCanvas(style)?'None':'"tight"'})
fig.savefig("${templateId}.svg", bbox_inches=${pythonHasCanvas(style)?'None':'"tight"'})
plt.show()
`
}

function advancedPython(id: Parameters<typeof advancedModel>[0], sheet: Sheet, style: FigureStyle): string {
  const size=figureRenderSize(style)
  const model=layoutAdvancedModel(id,advancedModel(id,sheet,style),style,size.width,size.height,sheet.columns)
  const settings = { title: style.title, subtitle: style.subtitle, width: style.widthCm/2.54, height: style.heightCm/2.54,
    opacity: style.seriesOpacity/100, lineWidth: style.lineWidth, symbolSize: style.symbolSize, showGrid: style.showGrid, showLegend: style.showLegend,
    showTitle: style.showTitle !== false, showXTicks: style.showXTicks !== false, showYTicks: style.showYTicks !== false,
    showXName: style.showXAxisName !== false, showYName: style.showYAxisName !== false, names: style.seriesLabels ?? {}, spines: style.spines, axisTicks: allAxisTicks(style), axisLineWidth: style.axisLineWidth, fontSize: style.fontSize }
  const chartExport = resolvedChartExport(id, sheet, style)
  return `${header(style)}
# Exact transformed geometry of the current data snapshot (no external data required).
import json
import numpy as np
from matplotlib.patches import Polygon, Patch
from matplotlib.lines import Line2D

model = json.loads(${JSON.stringify(JSON.stringify(model))})
cfg = json.loads(${JSON.stringify(JSON.stringify(settings))})
chart_style = ${pythonLiteral(chartExport)}
series_chart = chart_style["series"]
fig = plt.figure(figsize=(cfg["width"], cfg["height"]))
axes = []
for panel in model["panels"]:
    ax = fig.add_axes(panel["rect"], zorder=3 if panel.get("inset") else 1)
    axes.append(ax)
    ax.set_xlabel(panel["x"] if cfg["showXName"] else "", fontsize=cfg["fontSize"])
    ax.set_ylabel(panel["y"] if cfg["showYName"] else "", fontsize=cfg["fontSize"])
    if "xmin" in panel: ax.set_xlim(panel["xmin"], panel["xmax"])
    if "ymin" in panel: ax.set_ylim(panel["ymin"], panel["ymax"])
    if "xticks" in panel: ax.set_xticks(range(len(panel["xticks"])), panel["xticks"])
    if "yticks" in panel: ax.set_yticks(range(len(panel["yticks"])), panel["yticks"])
    if panel.get("equal"): ax.set_aspect("equal", adjustable="box")
    if panel.get("hideX") or not cfg["showXTicks"]: ax.tick_params(axis="x", labelbottom=False, bottom=False)
    if panel.get("hideY") or not cfg["showYTicks"]: ax.tick_params(axis="y", labelleft=False, left=False)
    ax.tick_params(labelsize=cfg["fontSize"])
    _edge_ticks(ax,cfg["axisTicks"],cfg["spines"],cfg["axisLineWidth"],hide_x=panel.get("hideX",False),hide_y=panel.get("hideY",False),category_x="xticks" in panel,category_y="yticks" in panel)
    ax.grid(cfg["showGrid"], linestyle=":", alpha=0.3) if cfg["showGrid"] else ax.grid(False)
handles, labels = [], []
for t in model["traces"]:
    ax = axes[t["panel"]]
    name = cfg["names"].get(t["name"], t["name"])
    alpha = t.get("opacity", 0.85 if t["kind"] == "polygon" else 1) * cfg["opacity"]
    spec = series_chart.get(t["name"]) or next((series_chart[key] for key in series_chart if t["name"] == key or str(t["name"]).startswith(key + " ")), {})
    color = spec.get("color", t["color"])
    if t["kind"] == "polygon":
        hatch = chart_style.get("hatches", {}).get(t["name"], "")
        for poly in t.get("polygons", []):
            c = poly.get("color", color)
            edge_w = 0 if spec.get("lineType") == "none" else spec.get("lineWidth", 0.5)
            edge_ls = {"solid":"-","dashed":"--","dotted":":","dashdot":"-.","double":"-","none":"None"}.get(spec.get("lineType","solid"), "-")
            ax.add_patch(Polygon(poly["points"], closed=True, facecolor=c, edgecolor=spec.get("color", c), linewidth=edge_w, linestyle=edge_ls, alpha=alpha, hatch=hatch))
            if spec.get("lineType") == "double" and edge_w:
                ax.add_patch(Polygon(poly["points"], closed=True, facecolor="none", edgecolor=spec.get("color", c), linewidth=max(0.6, float(edge_w) * 0.7), alpha=alpha))
        artist = Patch(facecolor=color, alpha=alpha, hatch=hatch)
    else:
        pts = np.array([p if p is not None else [np.nan,np.nan] for p in t.get("points", [])], dtype=float).reshape(-1,2)
        marker = chart_style.get("markers", {}).get(t["name"], "D" if t.get("symbol")=="diamond" else "o")
        if t["kind"] == "line":
            dash = chart_style.get("dashes", {}).get(t["name"], "--" if t.get("dash") else "-")
            hidden = spec.get("showLine") is False or spec.get("lineType") == "none" or dash == "None"
            width = 0 if hidden else spec.get("lineWidth", cfg["lineWidth"])
            mark = None if marker == "None" and not hidden else ("o" if marker == "None" else marker)
            if t.get("arrow"):
                ends = t.get("arrows") or []
                head = spec.get("arrowHead", "filled")
                size = float(spec.get("arrowSize", 10))
                style_map = {"none": "-", "open": "->", "filled": "-|>", "triangle": "-|>", "double": "<|-|>"}
                for x0, y0, x1, y1 in ends:
                    ax.annotate("", xy=(x1, y1), xytext=(x0, y0), arrowprops={"arrowstyle": style_map.get(head, "-|>"), "color": color, "lw": width or 1.2, "mutation_scale": size, "linestyle": "solid" if dash in ("-", "None") else dash, "alpha": spec.get("opacity", alpha), "fill": head != "open"})
                    if mark:
                        ax.plot([x0, x1], [y0, y1], linestyle="None", marker=mark, color=color, markersize=spec.get("markerSize", cfg["symbolSize"]), alpha=spec.get("opacity", alpha))
                artist = Line2D([0], [0], color=color, lw=width or 1.2, linestyle="-" if dash == "None" else dash, marker=mark)
            else:
                artist, = ax.plot(pts[:,0], pts[:,1], color=color, alpha=spec.get("opacity", alpha), linewidth=width, linestyle="None" if hidden else ("-" if dash == "None" else dash), marker=mark, markersize=spec.get("markerSize", cfg["symbolSize"]))
                if spec.get("lineType") == "double" and not hidden:
                    ax.plot(pts[:,0], pts[:,1], color=color, alpha=spec.get("opacity", alpha), linewidth=max(0.6, width * 0.7), linestyle="-")
        else:
            face = "white" if spec.get("markerFilled") is False else color
            artist = ax.scatter(pts[:,0], pts[:,1], facecolors=face, edgecolors=color, alpha=spec.get("opacity", alpha), s=(spec.get("markerSize", cfg["symbolSize"])*t.get("size",1))**2, marker=marker if marker != "None" else "o", zorder=5)
    if t.get("legend",True): handles.append(artist); labels.append(name)
${figureTitleCode(style, model.note??"")}
if cfg["showLegend"] and handles: fig.legend(handles, labels, loc="lower center", ncol=min(4,len(handles)), frameon=False)
${matplotlibObjectCode(pythonCanvasStyle(style))}
${numericAxesCode(style)}
fig.savefig("${id}.png", dpi=300, bbox_inches=${pythonHasCanvas(style)?'None':'"tight"'})
fig.savefig("${id}.svg", bbox_inches=${pythonHasCanvas(style)?'None':'"tight"'})
plt.show()
`
}


function groupedBarPython(style: FigureStyle, sheet: Sheet): string {
  const hidden = new Set(style.hiddenSeries ?? [])
  const groups = groupedBarSeries(sheet).filter((group) => !hidden.has(group.name))
  const lines = [
    'import numpy as np',
    'x = np.arange(len(df))',
    `groups = ${pythonLiteral(groups.map((group) => ({ name: group.name, mean: group.meanCol, error: group.errorCol, label: style.seriesLabels?.[group.name] || group.name })))}`,
    'n = max(1, len(groups))',
    'w = bar_width / n',
    'layout = chart_options.get("barLayout", "grouped")',
    'horizontal = layout == "horizontal"',
    'stacked = layout in ("stacked", "percent")',
    'bottom = np.zeros(len(df))',
    'totals = np.zeros(len(df))',
    'for group in groups:',
    '    totals += pd.to_numeric(df.iloc[:, group["mean"]], errors="coerce").fillna(0).to_numpy()',
    'for i, group in enumerate(groups):',
    '    spec = series_chart.get(group["name"], {})',
    '    values = pd.to_numeric(df.iloc[:, group["mean"]], errors="coerce").to_numpy(dtype=float)',
    '    errors = pd.to_numeric(df.iloc[:, group["error"]], errors="coerce").to_numpy(dtype=float)',
    '    if layout == "percent":',
    '        values = np.divide(values, totals, out=np.zeros_like(values), where=totals != 0) * 100',
    '    color = spec.get("color")',
    '    hatch = chart_style["hatches"].get(group["name"], "")',
    '    err = series_chart.get(group["name"] + "误差", spec)',
    '    yerr = errors if chart_options.get("showErrorBars", True) and not stacked else None',
    '    err_kw = {"ecolor": err.get("color", "#1A1A1A"), "elinewidth": 0 if err.get("lineType") == "none" else err.get("lineWidth", 1), "capsize": 3, "alpha": err.get("opacity", 1)}',
    '    offset = 0 if stacked else (i - (n - 1) / 2) * w',
    '    if horizontal:',
    '        bars = ax.barh(x + offset, values, w if not stacked else bar_width, left=bottom if stacked else None, xerr=yerr, label=group["label"], alpha=spec.get("opacity", series_alpha), linewidth=bar_edge, edgecolor="#1A1A1A", color=color, hatch=hatch, error_kw=err_kw)',
    '    else:',
    '        bars = ax.bar(x + offset, values, w if not stacked else bar_width, bottom=bottom if stacked else None, yerr=yerr, label=group["label"], alpha=spec.get("opacity", series_alpha), linewidth=bar_edge, edgecolor="#1A1A1A", color=color, hatch=hatch, error_kw=err_kw)',
    '    if chart_options.get("showValueLabels"):',
    '        ax.bar_label(bars, fmt="%.2f", padding=2)',
    '    if stacked:',
    '        bottom += np.nan_to_num(values, nan=0)',
  ]
  if (style.showSignificance !== false) {
    lines.push(`sig_col = ${significanceColumn(sheet)}`)
    lines.push('for i, mark in enumerate(df.iloc[:, sig_col]):')
    lines.push('    top = max((float(df.iloc[i, group["mean"]]) + float(df.iloc[i, group["error"]])) for group in groups) if groups else 0')
    const labels = style.significanceLabels ?? {}
    if (Object.keys(labels).length) lines.push(`    mark = ${JSON.stringify(labels)}.get(str(i), mark)`)
    lines.push('    ax.text(top + 0.8, i, str(mark), va="center") if horizontal else ax.text(i, top + 0.8, str(mark), ha="center")')
  }
  lines.push('if horizontal:')
  lines.push('    ax.set_yticks(x, df.iloc[:, 0])')
  lines.push('    ax.invert_yaxis()')
  lines.push('else:')
  lines.push('    ax.set_xticks(x, df.iloc[:, 0])')
  if (style.showLegend && groups.length) lines.push('ax.legend(frameon=False)')
  return lines.join('\n')
}

function pythonDualAxis(templateId: TemplateId, style: FigureStyle): boolean {
  return isDualAxisTemplate(templateId) || (templateId === 'multi-line-ci' && lineUsesDualAxis(style))
}

function pythonLiteral(value: unknown): string {
  return JSON.stringify(value).replace(/:true\b/g, ':True').replace(/:false\b/g, ':False').replace(/:null\b/g, ':None')
}

function chartStylePrelude(templateId: TemplateId, sheet: Sheet, style: FigureStyle): string {
  return `chart_style = ${pythonLiteral(resolvedChartExport(templateId, sheet, style))}
chart_options = chart_style["options"]
series_chart = chart_style["series"]`
}

function multiLinePython(style: FigureStyle, sheet: Sheet): string {
  const styles = resolvedLineStyles(sheet, style)
  const dual = lineUsesDualAxis(style)
  const overrides = style.dataLabelOverrides ?? {}
  const keys = lineSeriesKeys(sheet)
  const rightName = keys[1] ? (style.seriesLabels?.[keys[1]] || keys[1]) : ''
  const lines = [
    'import numpy as np',
    `series_styles = ${pythonLiteral(styles)}`,
    `overrides = ${pythonLiteral(overrides)}`,
    `dual_axis = ${dual ? 'True' : 'False'}`,
    ...(dual ? ['ax2 = ax.twinx()'] : []),
    'def _smooth_xy(xs, ys):',
    '    xs = np.asarray(xs, dtype=float)',
    '    ys = np.asarray(ys, dtype=float)',
    '    if len(xs) < 3:',
    '        return xs, ys',
    '    grid = np.linspace(xs[0], xs[-1], max(80, len(xs) * 12))',
    '    try:',
    '        from scipy.interpolate import PchipInterpolator',
    '        return grid, PchipInterpolator(xs, ys)(grid)',
    '    except Exception:',
    '        return grid, np.interp(grid, xs, ys)',
    'xs = pd.to_numeric(df.iloc[:, 0], errors="coerce")',
    'if xs.notna().all():',
    '    xs = xs.to_numpy(dtype=float)',
    'else:',
    '    xs = np.arange(len(df), dtype=float)',
    '    ax.set_xticks(xs, df.iloc[:, 0].astype(str))',
    'for n, i in enumerate(range(1, df.shape[1], 3)):',
    '    name = str(df.columns[i])',
    '    spec = series_styles.get(name)',
    '    if not spec:',
    '        continue',
    '    host = ax2 if dual_axis and int(spec.get("yAxisIndex", 0)) == 1 else ax',
    '    label = spec.get("label", name)',
    '    color = spec.get("color")',
    '    marker = {"circle":"o","rect":"s","triangle":"^","diamond":"D","cross":"x","none":"None"}.get(spec.get("marker","circle"), "o")',
    '    dash = {"solid":"-","dashed":"--","dotted":":","dashdot":"-.","double":"-","none":"None"}.get(spec.get("lineType","solid"), "-")',
    '    filled = spec.get("markerFilled", True) is not False',
    '    show_line = spec.get("showLine", True) is not False and spec.get("lineType") != "none"',
    '    ys = df.iloc[:, i].to_numpy(dtype=float)',
    '    plot_x, plot_y = (_smooth_xy(xs, ys) if spec.get("smooth") and not spec.get("step") else (xs, ys))',
    '    plot_kw = {"marker": None if marker == "None" or spec.get("smooth") else marker, "linewidth": spec.get("lineWidth", line_width) if show_line else 0, "markersize": spec.get("markerSize", marker_size), "alpha": spec.get("opacity", series_alpha), "label": label, "color": color, "linestyle": dash if show_line else "None"}',
    '    if marker != "None" and not filled:',
    '        plot_kw["markerfacecolor"] = "white"',
    '        plot_kw["markeredgecolor"] = color',
    '        plot_kw["markeredgewidth"] = 1.4',
    '    if spec.get("step"):',
    '        host.step(xs, ys, where="mid", **plot_kw)',
    '    else:',
    '        host.plot(plot_x, plot_y, **plot_kw)',
    '    if spec.get("lineType") == "double" and show_line:',
    '        host.plot(plot_x, plot_y, color=color, linewidth=max(0.6, float(spec.get("lineWidth", line_width)) * 0.7), linestyle="-", alpha=spec.get("opacity", series_alpha))',
    '    if spec.get("smooth") and marker != "None":',
    '        host.plot(xs, ys, linestyle="None", marker=marker, markersize=spec.get("markerSize", marker_size), color=color, markerfacecolor=("white" if not filled else color), markeredgecolor=color, alpha=series_alpha)',
    '    if spec.get("area"):',
    '        host.fill_between(xs, ys, alpha=0.16 * series_alpha, color=color)',
    '    if spec.get("errorBand", False):',
    '        band = series_chart.get(name + "误差带", {})',
    '        host.fill_between(xs, df.iloc[:, i+1], df.iloc[:, i+2], alpha=band.get("opacity", 0.16), color=band.get("color", color))',
    '        if band.get("lineWidth"):',
    '            band_dash = {"solid":"-","dashed":"--","dotted":":","dashdot":"-.","double":"-","none":"None"}.get(band.get("lineType","solid"), "-")',
    '            host.plot(xs, df.iloc[:, i+1], color=band.get("color", color), linewidth=band.get("lineWidth", 1), linestyle=band_dash, alpha=band.get("opacity", 1))',
    '            host.plot(xs, df.iloc[:, i+2], color=band.get("color", color), linewidth=band.get("lineWidth", 1), linestyle=band_dash, alpha=band.get("opacity", 1))',
  ]
  if (style.showLabels !== false && style.showDataLabels !== false) {
    lines.push('    for idx, value in enumerate(ys):')
    lines.push(`        text = overrides.get(f"{name}:{idx}", f"{float(value):.${displayDecimals(style)}f}")`)
    lines.push('        host.annotate(str(text), (xs[idx], value), textcoords="offset points", xytext=(0, 6), ha="center", fontsize=9)')
  }
  if (dual) {
    lines.push(`if ax2 is not None:`)
    lines.push(`    ax2.set_ylabel(${JSON.stringify(style.y2label || rightName)})`)
    lines.push('    handles, labels = ax.get_legend_handles_labels()')
    lines.push('    h2, l2 = ax2.get_legend_handles_labels()')
    lines.push('    if handles or h2:')
    lines.push('        ax.legend(handles + h2, labels + l2, frameon=False)')
  } else {
    lines.push('if ax.get_legend_handles_labels()[0]:')
    lines.push('    ax.legend(frameon=False)')
  }
  return lines.join('\n')
}

function dualAxisPython(style: FigureStyle): string {
  const hidden = new Set(style.hiddenSeries ?? [])
  const rename = style.seriesLabels ?? {}
  const colors = style.seriesColors ?? {}
  const lines = [
    'ax2 = ax.twinx()',
    'left_name = str(df.columns[1])',
    'right_name = str(df.columns[2])',
    `hidden = ${JSON.stringify([...hidden])}`,
    `rename = ${JSON.stringify(rename)}`,
    `colors = ${JSON.stringify(colors)}`,
    `palette = ${JSON.stringify(figureColors(style))}`,
    'if left_name not in hidden:',
    '    left_label = rename.get(left_name, left_name)',
    '    spec = series_chart.get(left_name, {})',
    '    ax.plot(df.iloc[:, 0], df.iloc[:, 1], color=spec.get("color", colors.get(left_name, palette[0])), linewidth=0 if spec.get("lineType") == "none" else spec.get("lineWidth", line_width), linestyle="None" if spec.get("lineType") == "none" else chart_style["dashes"].get(left_name, "-"), marker=chart_style["markers"].get(left_name, "o"), markersize=spec.get("markerSize", marker_size), alpha=spec.get("opacity", series_alpha), label=left_label, markerfacecolor=("white" if spec.get("markerFilled") is False else spec.get("color", colors.get(left_name, palette[0]))))',
    '    ax.set_ylabel(left_label)',
    'if right_name not in hidden:',
    '    right_label = rename.get(right_name, right_name)',
    '    spec = series_chart.get(right_name, {})',
    '    ax2.plot(df.iloc[:, 0], df.iloc[:, 2], color=spec.get("color", colors.get(right_name, palette[1 % len(palette)])), linestyle="None" if spec.get("lineType") == "none" else chart_style["dashes"].get(right_name, "--"), linewidth=0 if spec.get("lineType") == "none" else spec.get("lineWidth", line_width), marker=chart_style["markers"].get(right_name, "o"), markersize=spec.get("markerSize", marker_size), alpha=spec.get("opacity", series_alpha), label=right_label)',
    '    ax2.set_ylabel(right_label)',
  ]
  return lines.join('\n')
}

function combinationPython(id: TemplateId, style: FigureStyle): string {
  const pre = [
    'import numpy as np',
    'import pandas as pd',
    'def numeric(column):',
    '    return pd.to_numeric(column.astype(str).str.replace(",", "", regex=False), errors="coerce").replace([np.inf, -np.inf], np.nan)',
    'def nonnegative(column):',
    '    v = numeric(column)',
    '    return v.where(v >= 0)',
    'names = list(df.columns[1:])',
    'categories = df.iloc[:, 0].fillna("").astype(str)',
    'pos = np.arange(len(df))',
    `palette = ${JSON.stringify(figureColors(style))}`,
    `hidden = ${JSON.stringify(style.hiddenSeries ?? [])}`,
    `rename = ${JSON.stringify(style.seriesLabels ?? {})}`,
    `colors = ${JSON.stringify(style.seriesColors ?? {})}`,
    'def color(name, i): return colors.get(name, palette[i % len(palette)])',
    'def label(name): return rename.get(name, name)',
  ].join('\n')
  const body = {
    'bar-line-dual': `ax2 = ax.twinx()
if names[0] not in hidden:
    spec = series_chart.get(names[0], {})
    ax.bar(pos, numeric(df.iloc[:, 1]), width=bar_width, color=spec.get("color", color(names[0], 0)), alpha=series_alpha, label=label(names[0]), hatch=chart_style["hatches"].get(names[0], ""), edgecolor="#1A1A1A", linewidth=bar_edge)
if names[1] not in hidden:
    line = series_chart.get(names[1], {})
    ax2.plot(pos, numeric(df.iloc[:, 2]), color=line.get("color", color(names[1], 1)), marker=chart_style["markers"].get(names[1], "o"), linewidth=line.get("lineWidth", line_width), linestyle=chart_style["dashes"].get(names[1], "-"), markersize=line.get("markerSize", marker_size), alpha=line.get("opacity", series_alpha), label=label(names[1]))
ax.set_xticks(pos, categories)
ax2.set_ylabel(${JSON.stringify(style.y2label)})
`,
    'stacked-bar-total': `bottom = np.zeros(len(df))
components = [nonnegative(df.iloc[:, i+1]) for i in range(len(names))]
for i, name in enumerate(names):
    if name in hidden: continue
    vals = components[i]
    spec = series_chart.get(name, {})
    ax.bar(pos, vals, bottom=bottom, width=bar_width, color=spec.get("color", color(name, i)), alpha=series_alpha, label=label(name), hatch=chart_style["hatches"].get(name, ""), edgecolor="#1A1A1A", linewidth=bar_edge)
    bottom += vals.fillna(0).to_numpy()
if "完整合计" not in hidden and components:
    total = pd.concat(components, axis=1).sum(axis=1, min_count=len(components))
    total_spec = series_chart.get("完整合计", {})
    ax.plot(pos, total, color=total_spec.get("color", color("完整合计", len(names))), marker=chart_style["markers"].get("完整合计", "o"), linewidth=total_spec.get("lineWidth", line_width), linestyle=chart_style["dashes"].get("完整合计", "-"), markersize=total_spec.get("markerSize", marker_size), alpha=total_spec.get("opacity", series_alpha), label=label("完整合计"))
ax.set_xticks(pos, categories)
`,
    'stacked-area': `x = numeric(df.iloc[:, 0])
order = np.argsort(x.to_numpy(), kind="stable")
order = order[np.isfinite(x.to_numpy()[order])]
x = x.to_numpy()[order]
mode = chart_options.get("areaMode", "stacked")
opacity = float(chart_options.get("areaOpacity", 0.55)) * series_alpha
columns = [nonnegative(df.iloc[:, i+1]).to_numpy()[order] for i in range(len(names))]
totals = np.nansum(np.vstack(columns), axis=0) if columns else np.zeros(len(x))
bottom = np.zeros(len(x))
for i, name in enumerate(names):
    if name in hidden: continue
    v = columns[i]
    if mode == "percent":
        v = np.divide(v, totals, out=np.zeros_like(v), where=totals != 0) * 100
    spec = series_chart.get(name, {})
    base = np.zeros(len(x)) if mode == "overlay" else bottom
    ax.fill_between(x, base, base+v, color=spec.get("color", color(name, i)), alpha=opacity, label=label(name))
    if mode != "overlay":
        bottom += np.nan_to_num(v, nan=0)
    if chart_options.get("areaLine", True):
        top = base + np.nan_to_num(v, nan=0) if mode == "overlay" else bottom
        ax.plot(x, np.where(np.isfinite(v), top, np.nan), color=spec.get("color", color(name, i)), linewidth=spec.get("lineWidth", line_width), linestyle=chart_style["dashes"].get(name, "-"), alpha=series_alpha)
`,
    'observed-model': `x = numeric(df.iloc[:, 0])
obs = numeric(df.iloc[:, 1])
model = numeric(df.iloc[:, 2])
order = np.argsort(x.to_numpy(), kind="stable")
order = order[np.isfinite(x.to_numpy()[order])]
if names[0] not in hidden:
    spec = series_chart.get(names[0], {})
    ax.scatter(x, obs, color=spec.get("color", color(names[0], 0)), s=(spec.get("markerSize", marker_size)**2), marker=chart_style["markers"].get(names[0], "o"), alpha=series_alpha, label=label(names[0]), zorder=5, facecolors=("white" if spec.get("markerFilled") is False else spec.get("color", color(names[0], 0))), edgecolors=spec.get("color", color(names[0], 0)))
if names[1] not in hidden:
    model_spec = series_chart.get(names[1], {})
    ax.plot(x.to_numpy()[order], model.to_numpy()[order], color=model_spec.get("color", color(names[1], 1)), linewidth=model_spec.get("lineWidth", line_width), linestyle=chart_style["dashes"].get(names[1], "-"), marker=chart_style["markers"].get(names[1], "None"), markersize=model_spec.get("markerSize", marker_size), alpha=model_spec.get("opacity", series_alpha), label=label(names[1]))
`,
    'parity-plot': `x, y = numeric(df.iloc[:, 0]), numeric(df.iloc[:, 1])
valid = x.notna() & y.notna()
x, y = x[valid], y[valid]
low, high = (min(x.min(), y.min()), max(x.max(), y.max())) if len(x) else (0, 1)
pad = (high-low)*0.05 or max(abs(low)*0.05, 0.05)
low, high = low-pad, high+pad
if names[0] not in hidden:
    spec = series_chart.get(names[0], {})
    ax.scatter(x, y, s=(spec.get("markerSize", marker_size)**2), marker=chart_style["markers"].get(names[0], "o"), alpha=series_alpha, label=label(names[0]), zorder=5, facecolors=("white" if spec.get("markerFilled") is False else spec.get("color", color(names[0], 0))), edgecolors=spec.get("color", color(names[0], 0)))
if "1:1 参考线" not in hidden:
    ref = series_chart.get("1:1 参考线", {})
    ax.plot([low, high], [low, high], linestyle=chart_style["dashes"].get("1:1 参考线", "--"), color=ref.get("color", color("1:1 参考线", 1)), linewidth=ref.get("lineWidth", line_width), alpha=ref.get("opacity", series_alpha), label=label("1:1 参考线"))
ax.set(xlim=(low, high), ylim=(low, high))
`,
    'pareto': `ax2 = ax.twinx()
v = nonnegative(df.iloc[:, 1])
ranked = pd.DataFrame({"category": categories, "value": v}).dropna().sort_values("value", ascending=False, kind="stable")
pos = np.arange(len(ranked))
total = ranked.value.sum()
if names[0] not in hidden:
    ax.bar(pos, ranked.value, width=bar_width, color=color(names[0], 0), alpha=series_alpha, label=label(names[0]))
if "累计贡献 (%)" not in hidden:
    cumulative = ranked.value.cumsum() / total * 100 if total > 0 else np.full(len(ranked), np.nan)
    cum = series_chart.get("累计贡献 (%)", {})
    ax2.plot(pos, cumulative, marker=chart_style["markers"].get("累计贡献 (%)", "o"), color=cum.get("color", color("累计贡献 (%)", 1)), linewidth=cum.get("lineWidth", line_width), linestyle=chart_style["dashes"].get("累计贡献 (%)", "-"), markersize=cum.get("markerSize", marker_size), alpha=cum.get("opacity", series_alpha), label=label("累计贡献 (%)"))
    guide = series_chart.get("80% 参考线", {})
    ax2.axhline(80, linestyle=chart_style["dashes"].get("80% 参考线", "--"), color=guide.get("color", color("累计贡献 (%)", 1)), linewidth=guide.get("lineWidth", 1), alpha=guide.get("opacity", series_alpha))
ax.set_xticks(pos, ranked.category)
ax2.set_ylim(0, 100)
ax2.set_ylabel(${JSON.stringify(style.y2label)})
`,
  } as Partial<Record<TemplateId,string>>
  const legend = style.showLegend ? (isDualAxisTemplate(id)
    ? '\\nhandles, labels = ax.get_legend_handles_labels()\\nh2, l2 = ax2.get_legend_handles_labels()\\nif handles or h2: ax.legend(handles+h2, labels+l2, frameon=False)'
    : '\\nhandles, labels = ax.get_legend_handles_labels()\\nif handles: ax.legend(frameon=False)') : ''
  return pre + '\n' + (body[id] ?? '') + legend.replaceAll('\\n', '\n')
}

function plotBody(templateId: TemplateId, style: FigureStyle, sheet: Sheet): string {
  switch (templateId) {
    case 'bar-line-dual':
    case 'stacked-bar-total':
    case 'stacked-area':
    case 'observed-model':
    case 'parity-plot':
    case 'pareto':
      return combinationPython(templateId, style)
    case 'grouped-bar-error':
      return groupedBarPython(style, sheet)
    case 'multi-line-ci':
      return multiLinePython(style, sheet)
    case 'dual-axis':
      return dualAxisPython(style)
    case 'box-scatter':
      return `import numpy as np
groups = [g[df.columns[1]].to_numpy() for _, g in df.groupby(df.columns[0], sort=False)]
labels = list(dict.fromkeys(df.iloc[:, 0]))
box = series_chart.get("箱线", {})
bp = ax.boxplot(groups, tick_labels=labels, showmeans=chart_options.get("showMean", True), notch=chart_options.get("notch", False), patch_artist=True)
for artist in bp["boxes"] + bp["whiskers"] + bp["caps"] + bp["medians"]:
    artist.set_color(box.get("color", "#1A1A1A"))
    artist.set_linewidth(0 if box.get("lineType") == "none" else box.get("lineWidth", line_width))
    artist.set_alpha(box.get("opacity", series_alpha))
if chart_options.get("showPoints", True):
    spec = series_chart.get("观测点", {})
    for i, values in enumerate(groups, start=1):
        ax.scatter(np.full_like(values, i, dtype=float), values, s=(spec.get("markerSize", marker_size) ** 2), marker=chart_style["markers"].get("观测点", "o"), alpha=spec.get("opacity", series_alpha), facecolors=("white" if spec.get("markerFilled") is False else spec.get("color")), edgecolors=spec.get("color"))
if chart_options.get("showMean", True):
    mean_spec = series_chart.get("均值", {})
    ax.scatter(range(1, len(groups)+1), [float(np.mean(values)) for values in groups], marker=chart_style["markers"].get("均值", "D"), s=(mean_spec.get("markerSize", marker_size) ** 2), color=mean_spec.get("color"), alpha=mean_spec.get("opacity", series_alpha))`
    case 'kde-hist':
      return `from scipy.stats import gaussian_kde
import numpy as np
bins = int(chart_options.get("histBins", 10))
histtype = "step" if chart_options.get("histMode") == "step" else "bar"
for name, group in df.groupby(df.columns[0], sort=False):
    values = group.iloc[:, 1].to_numpy()
    if chart_style.get("preset") != "curve":
        ax.hist(values, bins=bins, density=True, histtype=histtype, alpha=0.28 * series_alpha, linewidth=bar_edge, label=f"{name} 直方图")
    if chart_options.get("histDensity", True):
        grid = np.linspace(values.min(), values.max(), 120)
        spec = series_chart.get(f"{name} 核密度", {})
        ax.plot(grid, gaussian_kde(values)(grid), color=spec.get("color"), linewidth=0 if spec.get("lineType") == "none" else spec.get("lineWidth", line_width), linestyle=chart_style["dashes"].get(f"{name} 核密度", "-"), alpha=spec.get("opacity", series_alpha), label=f"{name} 核密度")
ax.legend(frameon=False)`
    case 'corr-heatmap':
      return `import numpy as np
mat = df.set_index(df.columns[0])
cmap = {"YlGnBu": "YlGnBu", "Viridis": "viridis", "RdBu": "RdBu_r", "PuOr": "PuOr"}.get(${JSON.stringify(style.continuousColormap)}, "RdBu_r")
im = ax.imshow(mat, cmap=cmap, vmin=-1, vmax=1, alpha=series_alpha)
grid = series_chart.get("网格描边", {})
if chart_options.get("heatBorder") or grid:
    ax.set_xticks(np.arange(-0.5, mat.shape[1], 1), minor=True)
    ax.set_yticks(np.arange(-0.5, mat.shape[0], 1), minor=True)
    ax.grid(which="minor", color=grid.get("color", "#1A1A1A"), linestyle=chart_style["dashes"].get("网格描边", "-"), linewidth=0 if grid.get("lineType") == "none" else grid.get("lineWidth", 0.6))
    ax.tick_params(which="minor", bottom=False, left=False)
if chart_options.get("heatLabels", True):
    for i in range(mat.shape[0]):
        for j in range(mat.shape[1]):
            ax.text(j, i, f"{mat.iloc[i, j]:.${displayDecimals(style)}f}", ha="center", va="center")
ax.set_xticks(range(mat.shape[1]), mat.columns, rotation=30)
ax.set_yticks(range(mat.shape[0]), mat.index)
fig.colorbar(im, ax=ax, fraction=0.046)`
    case 'bubble-regression':
      return `import numpy as np
x, y, s = df.iloc[:, 1], df.iloc[:, 2], df.iloc[:, 3]
spec = series_chart.get("样本", next(iter(series_chart.values()), {}))
marker = chart_style["markers"].get("样本", "o")
face = "white" if spec.get("markerFilled") is False else None
ax.scatter(x, y, s=s * ((spec.get("markerSize", marker_size) ** 2) / 3), marker=marker, facecolors=face or spec.get("color"), edgecolors=spec.get("color"), alpha=spec.get("opacity", series_alpha))
if chart_options.get("scatterConnect"):
    order = np.argsort(x.to_numpy())
    ax.plot(x.to_numpy()[order], y.to_numpy()[order], linewidth=spec.get("lineWidth", line_width), alpha=series_alpha)
coef = np.polyfit(x, y, 1)
xx = np.linspace(x.min(), x.max(), 50)
if chart_options.get("scatterFit", True) or chart_style.get("preset") in ("", "fit"):
    fit = series_chart.get("拟合线", {})
    ax.plot(xx, np.polyval(coef, xx), color=fit.get("color"), linewidth=fit.get("lineWidth", line_width), linestyle=chart_style["dashes"].get("拟合线", "-"), alpha=fit.get("opacity", series_alpha), label="拟合线")
r2 = np.corrcoef(x, y)[0, 1] ** 2
ax.text(0.98, 0.05, f"R² = {r2:.${displayDecimals(style)}f}", transform=ax.transAxes, ha="right")`
    case 'radar':
      return `import numpy as np
labels = df.iloc[:, 0].tolist()
angles = np.linspace(0, 2*np.pi, len(labels), endpoint=False).tolist()
angles += angles[:1]
ax = plt.subplot(111, polar=True)
for col in df.columns[1:]:
    values = df[col].tolist(); values += values[:1]
    spec = series_chart.get(str(col), {})
    marker = chart_style["markers"].get(str(col), "o") if chart_options.get("radarMarkers", True) else None
    width = 0 if spec.get("lineType") == "none" else spec.get("lineWidth", line_width)
    ax.plot(angles, values, linewidth=width * (1.8 if spec.get("lineType") == "double" else 1), linestyle="None" if spec.get("lineType") == "none" else chart_style["dashes"].get(str(col), "-"), marker=marker, markersize=spec.get("markerSize", marker_size), alpha=spec.get("opacity", series_alpha), color=spec.get("color"), label=col, markerfacecolor=("white" if spec.get("markerFilled") is False else spec.get("color")))
    if chart_options.get("radarFill", True):
        ax.fill(angles, values, alpha=0.08 * series_alpha, color=spec.get("color"))
ax.set_xticks(angles[:-1], labels)
ax.legend(frameon=False, loc="upper right")`
    case 'sankey':
      return `# Matplotlib 无原生桑基图，这里用流量表打印，并可用第三方库重绘。
print(df.to_string(index=False))
ax.axis("off")
ax.table(cellText=df.values, colLabels=df.columns, loc="center")`
    case 'surface-3d':
      return `import numpy as np
from mpl_toolkits.mplot3d import Axes3D  # noqa: F401
ax = fig.add_subplot(111, projection="3d")
xs = [float("".join(ch for ch in c if ch.isdigit() or ch == ".")) for c in df.columns[1:]]
ys = df.iloc[:, 0].astype(float).to_numpy()
X, Y = np.meshgrid(xs, ys)
Z = df.iloc[:, 1:].astype(float).to_numpy()
cmap = {"YlGnBu": "YlGnBu", "Viridis": "viridis", "RdBu": "RdBu_r", "PuOr": "PuOr"}.get(${JSON.stringify(style.continuousColormap)}, "viridis")
surf = ax.plot_surface(X, Y, Z, cmap=cmap)
if chart_options.get("contourLines", True):
    ax.contour(X, Y, Z, zdir="z", offset=float(np.nanmin(Z)), cmap=cmap)
ax.set_zlabel("响应值")`
    default:
      return 'print(df.head())'
  }
}

export function paperStagesToCsv(stages: PaperStage[]): string {
  const lines = ['阶段,模式,指标,数值,GPR']
  stages.forEach((stage) => {
    stage.modes.forEach((mode, row) => {
      stage.indicators.forEach((indicator, col) => {
        lines.push(`${stage.label},${mode},${indicator},${stage.values[row][col]},${stage.gpr[row]}`)
      })
    })
  })
  return lines.join('\n')
}
