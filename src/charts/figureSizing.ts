import type { FigureStyle } from '../types'

// One logical paper geometry for every template; viewport width is a limit,
// not permission to stretch the paper independently of its chosen height.
export function figureAspect(style: Pick<FigureStyle,'widthCm'|'heightCm'>): number {
  const w=style.widthCm, h=style.heightCm
  return Number.isFinite(w)&&w>0&&Number.isFinite(h)&&h>0 ? w/h : 1.4
}
export function figureRenderSize(style: Pick<FigureStyle,'widthCm'|'heightCm'>, compact=false): {width:number;height:number} {
  const ratio=figureAspect(style)
  const heightLimit=compact?220:600, widthLimit=compact?400:1120
  const height=Math.max(1,Math.min(heightLimit,widthLimit/ratio))
  return {width:Math.max(1,Math.round(height*ratio)),height:Math.max(1,Math.round(height))}
}

// Fit only the on-screen paper; never change the user's cm dimensions or
// logical export size. A wide or tall page retains its chosen aspect ratio.
export function fitFigureWidth(style: Pick<FigureStyle,'widthCm'|'heightCm'>, viewport: {width:number;height:number}): number {
  const ratio=figureAspect(style)
  return Math.max(1,Math.floor(Math.min(viewport.width,viewport.height*ratio)))
}
