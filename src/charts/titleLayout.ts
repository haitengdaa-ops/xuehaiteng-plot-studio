import type { ChartAnchor, FigureStyle } from '../types'

export function titleOrient(style: FigureStyle): 'horizontal' | 'vertical' {
  return style.titleOrient === 'vertical' ? 'vertical' : 'horizontal'
}
export function titleLines(text: string, style: FigureStyle): string {
  if (titleOrient(style) === 'horizontal') return text
  return text.split('\n').map(line => Array.from(line).join('\n')).join('\n')
}
export function titleContent(style: FigureStyle): string {
  return style.elementStyles?.title?.text ?? style.title ?? ''
}
export function titleAnchor(style: FigureStyle): ChartAnchor | undefined {
  return style.titlePosition ?? (titleOrient(style) === 'vertical' ? {leftPct:2,topPct:5} : undefined)
}
export function moveTextAnchor(left: number, top: number, textWidth: number, textHeight: number, width: number, height: number): ChartAnchor {
  const clamp=(value: number, extent: number, size: number) =>
    Math.round(Math.max(2,Math.min(92,100-2-100*size/Math.max(1,extent),value))*10)/10
  return {leftPct:clamp(left,width,textWidth),topPct:clamp(top,height,textHeight)}
}
export function editTitle(style: FigureStyle, title: string): FigureStyle {
  return {...style,title,showTitle:true,elementStyles:{...style.elementStyles,title:{...style.elementStyles?.title,text:title}}}
}
export function escapePlotlyText(text: string): string {
  return text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\n/g,'<br>')
}
