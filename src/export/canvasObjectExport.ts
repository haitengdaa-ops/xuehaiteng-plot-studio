import type { FigureStyle } from '../types'
import { normalizeObjects, objectsSvg } from '../charts/canvasObjects'
const hasObjects=(style:FigureStyle)=>normalizeObjects(style.canvasObjects).some(o=>o.visible)
function loadImage(url:string):Promise<HTMLImageElement>{
  return new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error('图层图片加载失败'));img.src=url})
}
export async function overlayPng(url:string,style:FigureStyle):Promise<string>{
  if(!hasObjects(style))return url
  const chart=await loadImage(url),canvas=document.createElement('canvas')
  canvas.width=chart.naturalWidth;canvas.height=chart.naturalHeight
  const ctx=canvas.getContext('2d')
  if(!ctx)throw Error('无法生成标注图层')
  ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(chart,0,0)
  const svgUrl=URL.createObjectURL(new Blob([objectsSvg(style)],{type:'image/svg+xml;charset=utf-8'}))
  try{const overlay=await loadImage(svgUrl);ctx.drawImage(overlay,0,0,canvas.width,canvas.height);return canvas.toDataURL('image/png')}
  finally{URL.revokeObjectURL(svgUrl)}
}
export function overlaySvg(markup:string,style:FigureStyle):string{
  if(!hasObjects(style))return markup
  const parser=new DOMParser(),doc=parser.parseFromString(markup,'image/svg+xml'),root=doc.documentElement
  if(root.localName!=='svg')throw Error('无效 SVG 图形')
  const layer=parser.parseFromString(objectsSvg(style),'image/svg+xml').documentElement
  layer.setAttribute('width','100%');layer.setAttribute('height','100%');layer.setAttribute('preserveAspectRatio','none')
  const viewBox=root.getAttribute('viewBox')?.trim().split(/[ ,]+/).map(Number)
  if(viewBox?.length===4){layer.setAttribute('x',String(viewBox[0]));layer.setAttribute('y',String(viewBox[1]));layer.setAttribute('width',String(viewBox[2]));layer.setAttribute('height',String(viewBox[3]))}
  root.appendChild(doc.importNode(layer,true))
  return new XMLSerializer().serializeToString(root)
}
export async function overlaySvgUrl(url:string,style:FigureStyle):Promise<string>{
  if(!hasObjects(style))return url
  const response=await fetch(url),markup=await response.text()
  return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(overlaySvg(markup,style))
}
