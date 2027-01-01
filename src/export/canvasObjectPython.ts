import type { FigureStyle } from '../types'
import { normalizeObjects, objectGeometry, objectLines, objectsSvg } from '../charts/canvasObjects'
import { figureRenderSize } from '../charts/figureSizing'
import { isAxisTitle } from '../charts/axisTitles'
import { matplotlibFontFamilies } from '../theme/fonts'

export function matplotlibObjectCode(style:FigureStyle):string{
  const all=normalizeObjects(style.canvasObjects)
  const objects=all.filter(o=>o.visible)
  // Clear only the corresponding named x/y axes, never unrelated colorbars.
  const native=all.filter(o=>isAxisTitle(o.id)).flatMap(o=>{
    const match=/^__axis_title__:ec:([xy]):(\d+)$/.exec(o.id)
    if(!match)return []
    const index=Number(match[2])
    return ['if len(fig.axes) > '+index+': fig.axes['+index+'].set_'+match[1]+'label("")']
  }).join('\n')+'\n'
  if(!objects.length)return native
  const {width,height}=figureRenderSize(style)
  const config=objects.map(o=>({...o,...objectGeometry(o,width,height),lines:objectLines(o),fontFamily:matplotlibFontFamilies(o.fontFamily).join(', ')}))
  return `${native}# Paper-relative annotations, independent of data axes.
import json
from matplotlib.transforms import Affine2D
from matplotlib.patches import Rectangle, Ellipse, Polygon
from matplotlib.lines import Line2D
_objects=json.loads(${JSON.stringify(JSON.stringify(config))})
for _i,_o in enumerate(_objects):
    _z=100+_i
    _sx=fig.get_figwidth()*72/${width}
    _tf=Affine2D().rotate_deg(_o["rotation"]).translate(_o["cx"],_o["cy"]).scale(1/${width},-1/${height}).translate(0,1)+fig.transFigure
    _alpha=_o["opacity"]/100
    _edge=_o["color"]
    _fill=_o["fill"] if _o["filled"] else "none"
    _lw=_o["strokeWidth"]*_sx
    if _o["kind"]=="text":
        for _j,_line in enumerate(_o["lines"]):
            _yy=(_j-(len(_o["lines"])-1)/2)*_o["fontSize"]*1.2
            _p=fig.transFigure.inverted().transform(_tf.transform((0,_yy)))
            fig.text(*_p,_line,ha="center",va="center",fontsize=_o["fontSize"]*_sx,fontfamily=[x.strip().strip('"').strip("'") for x in _o["fontFamily"].split(",")],fontweight="bold" if _o["bold"] else "normal",rotation=-_o["rotation"],color=_edge,alpha=_alpha,zorder=_z)
    elif _o["kind"]=="rect":
        fig.add_artist(Rectangle((-_o["w"]/2,-_o["h"]/2),_o["w"],_o["h"],transform=_tf,facecolor=_fill,edgecolor=_edge,linewidth=_lw,alpha=_alpha,zorder=_z))
    elif _o["kind"]=="ellipse":
        fig.add_artist(Ellipse((0,0),_o["w"],_o["h"],transform=_tf,facecolor=_fill,edgecolor=_edge,linewidth=_lw,alpha=_alpha,zorder=_z))
    else:
        fig.add_artist(Line2D([_o["x0"],_o["x1"]],[_o["y0"],_o["y1"]],transform=_tf,color=_edge,linewidth=_lw,alpha=_alpha,zorder=_z))
        fig.add_artist(Polygon([(_o["x1"],_o["y1"]),(_o["ax"],_o["ay"]),(_o["bx"],_o["by"])],transform=_tf,facecolor=_edge,edgecolor="none",alpha=_alpha,zorder=_z))`
}
export function plotlyObjectCode(style:FigureStyle):string{
  if(!normalizeObjects(style.canvasObjects).some(o=>o.visible))return ''
  const {width,height}=figureRenderSize(style)
  return `# SVG annotation layer over the full logical figure, with fixed margins.
import base64
_svg=${JSON.stringify(objectsSvg(style))}
_src="data:image/svg+xml;base64,"+base64.b64encode(_svg.encode("utf-8")).decode("ascii")
_m=fig.layout.margin
_l,_r,_t,_b=(_m.l or 0),(_m.r or 0),(_m.t or 0),(_m.b or 0)
_pw=max(1,${width}-_l-_r)
_ph=max(1,${height}-_t-_b)
fig.update_layout(margin=dict(autoexpand=False),title=dict(automargin=False))
fig.add_layout_image(dict(source=_src,xref="paper",yref="paper",x=-_l/_pw,y=1+_t/_ph,sizex=${width}/_pw,sizey=${height}/_ph,xanchor="left",yanchor="top",sizing="stretch",layer="above"))`
}
