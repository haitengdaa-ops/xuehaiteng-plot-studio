import type { CustomPalette, FigureStyle, PaletteId } from '../types'

export type Palette = {
  id: PaletteId
  name: string
  kind: 'categorical' | 'sequential' | 'diverging' | 'print'
  colors: string[]
  note: string
  copyHint: string
}

export const PALETTES: Palette[] = [
  {
    id: 'nature',
    name: 'Nature 经典',
    kind: 'categorical',
    colors: ['#E64B35', '#4DBBD5', '#00A087', '#3C5488', '#F39B7F', '#8491B4', '#91D1C2', '#DC0000'],
    note: 'NPG 期刊常用分类色。红与绿同时出现时，请为色觉障碍读者增加线型或标记。',
    copyHint: 'Nature Publishing Group',
  },
  {
    id: 'science',
    name: 'Science 柔和',
    kind: 'categorical',
    colors: ['#3B4992', '#EE0000', '#008B45', '#631879', '#008280', '#BB0021', '#5F559B', '#A20056'],
    note: 'AAAS / ggsci 风格，饱和度适中，适合多序列折线。',
    copyHint: 'Science / AAAS',
  },
  {
    id: 'lancet',
    name: 'Lancet 低饱和',
    kind: 'categorical',
    colors: ['#00468B', '#ED0000', '#42B540', '#0099B4', '#925E9F', '#FDAF91', '#AD002A', '#ADB6B6'],
    note: '低饱和医学期刊色。绿色与红色并列时建议改用线型区分。',
    copyHint: 'The Lancet',
  },
  {
    id: 'bmj',
    name: 'BMJ 对比',
    kind: 'categorical',
    colors: ['#2A6EBB', '#F0AB00', '#C50084', '#7D5CC6', '#E37222', '#69BE28', '#00B2A9', '#CD202C'],
    note: '对比明确，适合分组柱状图。避免仅靠红绿编码显著性。',
    copyHint: 'The BMJ',
  },
  {
    id: 'viridis',
    name: 'Viridis 连续',
    kind: 'sequential',
    colors: ['#440154', '#46327E', '#365C8D', '#277F8E', '#1FA187', '#4AC16D', '#A0DA39', '#FDE725'],
    note: '感知均匀、印刷友好，可替代彩虹色阶。',
    copyHint: 'Viridis',
  },
  {
    id: 'ylgnbu',
    name: 'YlGnBu 连续',
    kind: 'sequential',
    colors: ['#FFFFD9', '#EDF8B1', '#C7E9B4', '#7FCDBB', '#41B6C4', '#1D91C0', '#225EA8', '#0C2C84'],
    note: '图 4.15 综合指数热力图所用色阶。',
    copyHint: 'YlGnBu',
  },
  {
    id: 'gray',
    name: '灰度印刷安全',
    kind: 'print',
    colors: ['#1A1A1A', '#4D4D4D', '#737373', '#969696', '#BDBDBD', '#D9D9D9', '#595959', '#8C8C8C'],
    note: '黑白印刷仍可区分。配合线型、填充与标记使用。',
    copyHint: 'Print-safe gray',
  },
]

export const DIVERGING: Record<'RdBu' | 'PuOr', string[]> = {
  RdBu: ['#67001F', '#B2182B', '#D6604D', '#F4A582', '#FDDBC7', '#D1E5F0', '#92C5DE', '#4393C3', '#2166AC', '#053061'],
  PuOr: ['#7F3B08', '#B35806', '#E08214', '#FDB863', '#FEE0B6', '#D8DAEB', '#B2ABD2', '#8073AC', '#542788', '#2D004B'],
}

export function paletteById(id: PaletteId): Palette {
  return PALETTES.find((palette) => palette.id === id) ?? PALETTES[0]
}

export function resolveColors(id: PaletteId, custom: CustomPalette[]): string[] {
  const extra = custom.find((palette) => palette.id === id)
  if (extra) return extra.colors
  return paletteById(id).colors
}

export const COLOR_RULES = [
  '避免仅用红绿对比传达差异：约 8% 男性读者存在红绿色觉差异，请叠加线型、标记或文字。',
  '连续变量不要使用彩虹色阶（jet / rainbow）。优先 Viridis、YlGnBu 等感知均匀色阶。',
  '发散色阶用于有明确中点的量（相关系数、偏差），中点应对齐 0。',
  '灰度印刷稿请检查色块在去色后是否仍可区分，并保留数值标注。',
]

export function normalizeCustomPalette(raw: unknown): CustomPalette | undefined {
  if(!raw||typeof raw!=='object')return undefined
  const p=raw as Partial<CustomPalette>
  if(typeof p.id!=='string'||!p.id||!Array.isArray(p.colors))return undefined
  const colors=p.colors.filter((c):c is string=>typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c)).slice(0,64)
  if(colors.length<2)return undefined
  return {id:p.id,name:typeof p.name==='string'&&p.name.trim()?p.name.trim().slice(0,80):'自定义配色',colors:[...colors]}
}
// Automatic series colours must remain readable on the white export paper.
// Keep the original continuous stops untouched; their light endpoints encode data.
export function whiteContrast(color: string): number {
  if(!/^#[0-9a-f]{6}$/i.test(color))return 1
  const rgb=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16)/255)
  const linear=rgb.map(c=>c<=.04045?c/12.92:Math.pow((c+.055)/1.055,2.4))
  return 1.05/(.2126*linear[0]+.7152*linear[1]+.0722*linear[2]+.05)
}
export const AUTO_SERIES_CONTRAST=4.5
export function readableSeriesColor(color: string): string {
  if(!/^#[0-9a-f]{6}$/i.test(color))return '#333333'
  if(whiteContrast(color)>=AUTO_SERIES_CONTRAST)return color
  const rgb=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16))
  const scaled=(factor:number)=>'#'+rgb.map(c=>Math.floor(c*factor).toString(16).padStart(2,'0')).join('')
  let lo=0,hi=1
  for(let i=0;i<24;i++){const mid=(lo+hi)/2;if(whiteContrast(scaled(mid))>=AUTO_SERIES_CONTRAST)lo=mid;else hi=mid}
  return scaled(lo)
}
export function seriesPalette(colors: readonly string[], darkFirst=false): string[] {
  const ordered=darkFirst?[...colors].sort((a,b)=>whiteContrast(b)-whiteContrast(a)):[...colors]
  return ordered.map(readableSeriesColor)
}
export function rawFigureColors(style: Pick<FigureStyle,'paletteId'|'customPalette'>): string[] {
  return normalizeCustomPalette(style.customPalette)?.colors??paletteById(style.paletteId).colors
}
export function figureColors(style: Pick<FigureStyle,'paletteId'|'customPalette'>): string[] {
  const custom=normalizeCustomPalette(style.customPalette)
  return seriesPalette(rawFigureColors(style),!custom&&paletteById(style.paletteId).kind==='sequential')
}
export function applyBuiltinPalette(style: FigureStyle,id: PaletteId): FigureStyle {
  const next={...style,paletteId:id}
  delete next.customPalette
  return next
}
export function applyCustomPalette(style: FigureStyle,palette: CustomPalette): FigureStyle {
  const customPalette=normalizeCustomPalette(palette)
  return customPalette?{...style,customPalette}:style
}
export const CONTINUOUS_PALETTES=[
  {id:'YlGnBu',colors:paletteById('ylgnbu').colors},
  {id:'Viridis',colors:paletteById('viridis').colors},
  {id:'RdBu',colors:DIVERGING.RdBu},
  {id:'PuOr',colors:DIVERGING.PuOr},
] as const
// Plotly has no built-in PuOr scale, so every continuous choice is passed as
// explicit stops that match the swatches in the palette laboratory.
export function plotlyColorscale(id: FigureStyle['continuousColormap']): [number, string][] {
  const colors=CONTINUOUS_PALETTES.find(palette=>palette.id===id)?.colors??paletteById('viridis').colors
  return colors.map((color,index)=>[index/Math.max(1,colors.length-1), color])
}
