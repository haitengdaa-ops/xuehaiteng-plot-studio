import type { EChartsOption } from 'echarts'
import type { FigureStyle, PaperStage, Sheet, TemplateId } from '../types'
import type { EvaluationResult } from '../engine/evaluate'
import { buildOption, buildSurfacePayload } from './buildOption'
import { buildCriticWeightOption, buildMcWinrateOption, buildPaperHeatmapOption, buildStageDecayOption } from './paperOptions'
import { applyCartesianAxes } from './axes'
import { applyElementStyles } from './elementStyles'
import { applyGraphicStyles } from './graphicStyles'
import { applySeriesPresentation } from './seriesPresentation'
import { setLayoutViewport } from './layout'
import { isCartesianTemplate, isDualAxisTemplate, isPlotlyTemplate } from '../theme/presets'
import { applyLineStyles, lineUsesDualAxis } from './lineStyles'
import { applyChartStyles } from './chartStyles'
import { decorateLineStrokes } from './strokePass'
import { isScientificPlotly, scientificPayload } from './scientificPlotly'
import { cartesianAxisTitles, plotlyAxisTitles } from './axisTitles'
import { figureRenderSize } from './figureSizing'

export type FigureContext={evaluation?:EvaluationResult;stages:PaperStage[];winrate?:Record<string,Record<string,number>>;sampleCount?:number}
export function figureOption(id:TemplateId,sheet:Sheet,style:FigureStyle,context:FigureContext,size:{width:number;height:number}):EChartsOption{
  setLayoutViewport(size.width,size.height,true)
  const ev=context.evaluation
  const built=ev&&id==='e-critic-heatmap'?buildPaperHeatmapOption(ev,context.stages,style)
    :ev&&id==='stage-mean-decay'?buildStageDecayOption(ev,context.stages,style)
    :ev&&id==='critic-weights'?buildCriticWeightOption(ev,style)
    :ev&&id==='mc-winrate'?buildMcWinrateOption(ev,context.winrate??{},style,context.sampleCount??20000)
    :buildOption(id,sheet,style)
  const dual=isDualAxisTemplate(id)||(id==='multi-line-ci'&&lineUsesDualAxis(style))
  const axes=isCartesianTemplate(id)?applyCartesianAxes(built,style,dual):built
  const presented=applySeriesPresentation(applyGraphicStyles(applyElementStyles(axes,style),style),style,sheet)
  return id==='multi-line-ci'?decorateLineStrokes(applyLineStyles(presented,style,sheet),style):applyChartStyles(presented,style,id)
}
export function figurePlotly(id:TemplateId,sheet:Sheet,style:FigureStyle){
  return isScientificPlotly(id)?scientificPayload(id,sheet,style):buildSurfacePayload(sheet,style,id==='surface-contour')
}
export function figureAxisTitles(id:TemplateId,sheet:Sheet,style:FigureStyle,context:FigureContext,size=figureRenderSize(style)){
  if(isPlotlyTemplate(id))return plotlyAxisTitles(figurePlotly(id,sheet,style),style,size)
  return cartesianAxisTitles(figureOption(id,sheet,style,context,size),style,size)
}
