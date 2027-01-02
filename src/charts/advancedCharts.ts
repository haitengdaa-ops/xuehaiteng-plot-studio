import type { EChartsOption } from 'echarts'
import type { FigureStyle, Sheet, TemplateId } from '../types'
import { boxStats, gaussianKde, mean, parseNumber, pearson, sampleStd } from '../engine/stats'
import { figureColors } from '../theme/palettes'
import { legendOption, getLayoutViewport, correlationTriangleRects, cartesianLayout, setLayoutViewport } from './layout'
import { resolvedChartOptions, resolveSeriesChartStyle } from './chartStyles'
import { echartsDash, echartsMarker, lineHidden } from './lineStyles'

export const ADVANCED_IDS = ["raincloud","joint-marginal","model-residual","inset-zoom","ridge-density","cluster-heatmap","taylor-diagram","forest-interval","bland-altman","ecdf","qq-normal","waterfall-change","dumbbell","slope-graph","lollipop","control-chart","rolling-mean","step-response","normalized-stack","scatter-matrix","ternary-scatter","pca-biplot","correlation-triangle","sobol-intervals","vector-scalar-field","broken-axis-bars"] as const
type AdvancedId = typeof ADVANCED_IDS[number]
export function isAdvancedChart(id: TemplateId): id is AdvancedId { return (ADVANCED_IDS as readonly string[]).includes(id) }
type Point = [number, number]
type Poly = { points: Point[]; color?: string }
type Trace = { name: string; panel: number; kind: 'line'|'scatter'|'polygon'; color: string; points?: (Point|null)[]; polygons?: Poly[]; dash?: boolean; opacity?: number; symbol?: string; size?: number; legend?: boolean; arrow?: boolean; arrows?: [number,number,number,number][] }
type Panel = { rect: [number,number,number,number]; x: string; y: string; xmin?: number; xmax?: number; ymin?: number; ymax?: number; xticks?: string[]; yticks?: string[]; hideX?: boolean; hideY?: boolean; equal?: boolean; inset?: boolean }
type Model = { panels: Panel[]; traces: Trace[]; note?: string }
const sequence = (n: number) => Array.from({length:n}, (_,i)=>i)
const extent = (xs: number[]): [number,number] => {
  if (!xs.length) return [0,1]
  let a=Infinity,b=-Infinity
  for(const x of xs){a=Math.min(a,x);b=Math.max(b,x)}
  const pad=(b-a)*0.06 || Math.max(0.05,Math.abs(a)*0.06)
  return [a-pad,b+pad]
}
const range = (a:number,b:number,n=100) => sequence(n).map(i=>a+(b-a)*i/(n-1))
const rect = (x0:number,x1:number,y0:number,y1:number):Point[] => [[x0,y0],[x1,y0],[x1,y1],[x0,y1]]
const segments = (lines:Point[][]):(Point|null)[] => lines.flatMap(p=>[...p,null])
const finite = (v:number|null):v is number => v!==null && Number.isFinite(v)
const normCdf = (x:number) => {
  const z=Math.abs(x)/Math.sqrt(2), t=1/(1+0.3275911*z)
  const e=1-(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-0.284496736)*t+0.254829592)*t*Math.exp(-z*z)
  return (1+Math.sign(x)*e)/2
}
const normQuantile = (p:number) => {let lo=-8,hi=8;for(let i=0;i<60;i++){const m=(lo+hi)/2;if(normCdf(m)<p)lo=m;else hi=m}return(lo+hi)/2}
const hue = (t:number) => {
  const u=Math.max(0,Math.min(1,t))
  return '#'+[Math.round(239-208*u),Math.round(246-156*u),Math.round(255-83*u)].map(v=>v.toString(16).padStart(2,'0')).join('')
}
export function advancedModel(id:AdvancedId,sheet:Sheet,style:FigureStyle):Model {
  const colors=figureColors(style)
  const traces:Trace[]=[]
  const panels:Panel[]=[{rect:[0.13,0.17,0.80,0.66],x:style.xlabel,y:style.ylabel}]
  const p=panels[0]
  const name=(i:number)=>sheet.columns[i] || '系列 '+(i+1)
  const v=(r:string[],i:number)=>parseNumber(r[i]??'')
  const rows=sheet.rows
  const pairs=(a=0,b=1):Point[]=>rows.flatMap(r=>{const x=v(r,a),y=v(r,b);return finite(x)&&finite(y)?[[x,y] as Point]:[]})
  const color=(n:number,key:string)=>style.seriesColors?.[key]||colors[n%colors.length]
  const add=(kind:Trace['kind'],key:string,i:number,extra:Partial<Trace>)=>{
    if(style.hiddenSeries?.includes(key))return
    traces.push({kind,name:key,panel:0,color:color(i,key),...extra})
  }
  const line=(key:string,i:number,points:(Point|null)[],extra:Partial<Trace>={})=>add('line',key,i,{points,...extra})
  const scatter=(key:string,i:number,points:Point[],extra:Partial<Trace>={})=>add('scatter',key,i,{points,...extra})
  const poly=(key:string,i:number,polygons:Poly[],extra:Partial<Trace>={})=>add('polygon',key,i,{polygons,...extra})
  const groups=new Map<string,number[]>()
  for(const r of rows){const n=(r[0]??'').trim(),y=v(r,1);if(n&&finite(y)){const arr=groups.get(n)??[];arr.push(y);groups.set(n,arr)}}
  const grouped=[...groups.entries()]
  const numericRows=rows.filter(r=>finite(v(r,0))).slice().sort((a,b)=>v(a,0)!-v(b,0)!)
  const xy=(col:number,rs=numericRows):(Point|null)[]=>rs.map((r):Point|null=>{const x=v(r,0),y=v(r,col);return finite(x)&&finite(y)?[x,y]:null})
  const category=(labels:string[],axis:'x'|'y')=>{
    if(axis==='x'){p.xticks=labels;p.xmin=-1;p.xmax=Math.max(1,labels.length)}
    else {p.yticks=labels;p.ymin=-1;p.ymax=Math.max(1,labels.length)}
  }
  const horizontal=(key:string,i:number,xs:number[],y:number,dash=true)=>line(key,i,[[xs[0],y],[xs[1],y]],{dash})
  if(id==='scatter-matrix'){
    const n=Math.min(sheet.columns.length,4)
    if(n<2)return {panels,traces,note:'至少需要两个数值列。'}
    const columns=sequence(n).map(i=>rows.map(r=>v(r,i)).filter(finite))
    const bounds=columns.map(extent)
    panels.length=0
    const cell=0.72/n, gap=0.022
    for(let r=0;r<n;r++)for(let c=0;c<n;c++){
      const k=r*n+c, b=0.17+(n-1-r)*cell
      panels.push({rect:[0.15+c*cell,b,cell-gap,cell-gap],x:r===n-1?name(c):'',y:c===0?name(r):'',xmin:bounds[c][0],xmax:bounds[c][1],...(r===c?{ymin:0}:{ymin:bounds[r][0],ymax:bounds[r][1]}),hideX:r!==n-1,hideY:c!==0})
      if(r===c){
        const [lo,hi]=bounds[c], count=resolvedChartOptions(style).histBins, w=(hi-lo)/count, freq=sequence(count).map(()=>0)
        for(const z of columns[c])freq[Math.min(count-1,Math.max(0,Math.floor((z-lo)/w)))]++
        poly(name(c)+' 频数',c,freq.map((z,i)=>({points:rect(lo+i*w,lo+(i+1)*w,0,z)})),{panel:k,legend:false})
      }else scatter(name(c)+' / '+name(r),0,pairs(c,r),{panel:k,legend:false,size:0.55})
    }
  }else if(id==='ternary-scatter'){
    const h=Math.sqrt(3)/2, to=(a:number,b:number,c:number):Point=>{const s=a+b+c;return [(b+0.5*c)/s,h*c/s]}
    p.xmin=-0.12;p.xmax=1.12;p.ymin=-0.12;p.ymax=h+0.12;p.equal=true;p.hideX=true;p.hideY=true
    line('组成边界',0,[[0,0],[1,0],[0.5,h],[0,0]],{legend:false,color:style.seriesColors?.['组成边界']??'#343A40'})
    const grid:Point[][]=[]
    for(const q of [0.2,0.4,0.6,0.8]){
      grid.push([to(q,1-q,0),to(q,0,1-q)],[to(1-q,q,0),to(0,q,1-q)],[to(1-q,0,q),to(0,1-q,q)])
    }
    if(style.showGrid!==false)line('20% 组成网格',0,segments(grid),{opacity:0.8,legend:false,color:style.seriesColors?.['20% 组成网格']??'#9AA4AE'})
    const pts=rows.flatMap(r=>{const a=v(r,0),b=v(r,1),c=v(r,2);return finite(a)&&finite(b)&&finite(c)&&a>=0&&b>=0&&c>=0&&a+b+c>0?[to(a,b,c)]:[]})
    scatter('组成测点',0,pts)
    const labels=[name(0)+'（左）',name(1)+'（右）',name(2)+'（顶）']
    p.x=labels.join(' · ')
  }else if(id==='pca-biplot'){
    const n=sheet.columns.length-1
    if(n<2||n>12)return {panels,traces,note:'需要 2–12 个数值变量。'}
    const raw=rows.map(r=>sequence(n).map(i=>v(r,i+1))).filter(r=>r.every(finite)) as number[][]
    if(raw.length<3)return {panels,traces,note:'至少需要 3 个共同完整样本。'}
    const mu=sequence(n).map(i=>mean(raw.map(r=>r[i]))),sd=sequence(n).map(i=>sampleStd(raw.map(r=>r[i])))
    if(sd.some(s=>s<=0))return {panels,traces,note:'包含零方差变量，请移除后再进行标准化 PCA。'}
    const z=raw.map(r=>r.map((x,i)=>(x-mu[i])/sd[i]))
    const a=sequence(n).map(i=>sequence(n).map(k=>z.reduce((s,r)=>s+r[i]*r[k],0)/(z.length-1)))
    const eig=sequence(n).map(i=>sequence(n).map(k=>i===k?1:0) as number[])
    // Symmetric Jacobi rotations: retain the full eigensystem, including repeated eigenvalues.
    for(let iter=0;iter<100*n*n;iter++){
      let u=0,w=1, largest=0
      for(let i=0;i<n;i++)for(let k=i+1;k<n;k++)if(Math.abs(a[i][k])>largest){largest=Math.abs(a[i][k]);u=i;w=k}
      if(largest<1e-12)break
      const theta=0.5*Math.atan2(2*a[u][w],a[w][w]-a[u][u]),c=Math.cos(theta),s=Math.sin(theta)
      const aa=a[u][u],bb=a[w][w],ab=a[u][w]
      for(let k=0;k<n;k++)if(k!==u&&k!==w){const x=a[k][u],y=a[k][w];a[k][u]=a[u][k]=c*x-s*y;a[k][w]=a[w][k]=s*x+c*y}
      a[u][u]=c*c*aa-2*s*c*ab+s*s*bb;a[w][w]=s*s*aa+2*s*c*ab+c*c*bb;a[u][w]=a[w][u]=0
      for(let k=0;k<n;k++){const x=eig[k][u],y=eig[k][w];eig[k][u]=c*x-s*y;eig[k][w]=s*x+c*y}
    }
    const order=sequence(n).sort((i,k)=>a[k][k]-a[i][i]),u=order[0],w=order[1],l1=Math.max(0,a[u][u]),l2=Math.max(0,a[w][w])
    const scores=z.map(r=>[r.reduce((s,x,i)=>s+x*eig[i][u],0),r.reduce((s,x,i)=>s+x*eig[i][w],0)] as Point)
    const scale=Math.max(1,...scores.flatMap(q=>q.map(Math.abs)))*0.75
    p.x='PC1 ('+(100*l1/n).toFixed(1)+'%)';p.y='PC2 ('+(100*l2/n).toFixed(1)+'%)';p.equal=true
    const loads=sequence(n).map(i=>[eig[i][u]*Math.sqrt(l1)*scale,eig[i][w]*Math.sqrt(l2)*scale] as Point)
    const xb=extent([...scores.map(q=>q[0]),0,...loads.map(q=>q[0])]), yb=extent([...scores.map(q=>q[1]),0,...loads.map(q=>q[1])])
    p.xmin=xb[0];p.xmax=xb[1];p.ymin=yb[0];p.ymax=yb[1]
    scatter('样本得分',0,scores)
    for(let i=0;i<n;i++){const [x,y]=loads[i]
      line(name(i+1)+' 载荷 × '+scale.toFixed(2),i+1,[[0,0],[x,y]],{arrow:true,arrows:[[0,0,x,y]]})
    }
  }else if(id==='correlation-triangle'){
    const n=sheet.columns.length
    if(n<2||n>12)return {panels,traces,note:'需要 2–12 个数值变量。'}
    const complete=rows.map(r=>sequence(n).map(i=>v(r,i))).filter(r=>r.every(finite)) as number[][]
    if(complete.length<2)return {panels,traces,note:'至少两个共同完整样本。'}
    const columns=sequence(n).map(i=>complete.map(r=>r[i]))
    if(columns.some(c=>sampleStd(c)<=0))return {panels,traces,note:'零方差变量的相关系数未定义，请移除。'}
    category(sheet.columns,'x');category(sheet.columns,'y');p.equal=true
    const circles:Poly[]=[],cells:Poly[]=[]
    const rgb=(r:number)=>r>=0?'#'+[Math.round(245-190*r),Math.round(245-105*r),Math.round(245-45*r)].map(x=>x.toString(16).padStart(2,'0')).join(''):'#'+[Math.round(245-32*(-r)),Math.round(245-170*(-r)),Math.round(245-175*(-r))].map(x=>x.toString(16).padStart(2,'0')).join('')
    for(let i=0;i<n;i++)for(let k=0;k<n;k++){
      const r=Math.max(-1,Math.min(1,pearson(columns[i],columns[k]))),y=n-1-i
      if(i<=k){const radius=0.44*Math.sqrt(Math.abs(r));circles.push({points:range(0,2*Math.PI,40).map(t=>[k+radius*Math.cos(t),y+radius*Math.sin(t)] as Point),color:rgb(r)})}
      else cells.push({points:rect(k-.47,k+.47,y-.47,y+.47),color:rgb(r)})
    }
    p.yticks=sheet.columns.slice().reverse()
    poly('Pearson r · 色块',0,cells,{legend:false});poly('Pearson r · 圆面积',1,circles,{legend:false})
    panels.push({rect:[0.87,0.24,0.025,0.55],x:'',y:'r',hideX:true,xmin:0,xmax:1,ymin:-1,ymax:1})
    poly('相关系数色标',0,sequence(40).map(i=>({points:rect(0,1,-1+i/20,-1+(i+1)/20),color:rgb(-1+(i+.5)/20)})),{panel:1,legend:false})
  }else if(id==='sobol-intervals'){
    category(rows.map(r=>r[0]??''),'x')
    for(const [col,offset,idx] of [[1,-.19,0],[4,.19,1]]){
      const bars:Poly[]=[],errors:Point[][]=[]
      rows.forEach((r,i)=>{const y=v(r,col),lo=v(r,col+1),hi=v(r,col+2)
        if(!finite(y)||!finite(lo)||!finite(hi)||lo>y||hi<y)return
        const x=i+offset;bars.push({points:rect(x-.16,x+.16,Math.min(0,y),Math.max(0,y))})
        errors.push([[x,lo],[x,hi]],[[x-.055,lo],[x+.055,lo]],[[x-.055,hi],[x+.055,hi]])
      })
      poly(name(col),idx,bars);line(name(col)+' 区间',idx,segments(errors),{legend:false})
    }
  }else if(id==='vector-scalar-field'){
    const pts=rows.flatMap(r=>{const a=sequence(5).map(i=>v(r,i));return a.every(finite)?[a as number[]]:[]})
    if(!pts.length)return {panels,traces,note:'需要完整 X、Y、U、V、标量。'}
    const xs=[...new Set(pts.map(a=>a[0]))].sort((a,b)=>a-b),ys=[...new Set(pts.map(a=>a[1]))].sort((a,b)=>a-b)
    const step=(a:number[])=>a.length>1?Math.min(...a.slice(1).map((x,i)=>x-a[i])):1
    const dx=step(xs),dy=step(ys),lo=Math.min(...pts.map(a=>a[4])),hi=Math.max(...pts.map(a=>a[4])),max=Math.max(...pts.map(a=>Math.hypot(a[2],a[3])))
    const scale=max>0?.72*Math.min(dx,dy)/max:0
    p.rect=[0.12,0.17,0.70,0.66];p.equal=true
    poly('标量场',0,pts.map(([x,y,,,s])=>({points:rect(x-dx/2,x+dx/2,y-dy/2,y+dy/2),color:hue((s-lo)/(hi-lo||1))})),{legend:false,opacity:1})
    const arrows:Point[][]=[]
    const heads:[number,number,number,number][]=[]
    for(const [x,y,u,w] of pts){if(u===0&&w===0)continue;const ex=x+u*scale,ey=y+w*scale
      arrows.push([[x,y],[ex,ey]]); heads.push([x,y,ex,ey])
    }
    line('矢量（统一比例）',1,segments(arrows),{color:'#172532',arrow:true,arrows:heads})
    panels.push({rect:[0.87,0.24,0.025,0.52],x:'',y:name(4),hideX:true,xmin:0,xmax:1,ymin:lo,ymax:hi===lo?lo+1:hi})
    poly('标量色标',0,sequence(32).map(i=>({points:rect(0,1,lo+(hi-lo||1)*i/32,lo+(hi-lo||1)*(i+1)/32),color:hue((i+.5)/32)})),{panel:1,legend:false,opacity:1})
  }else if(id==='broken-axis-bars'){
    const data=rows.flatMap(r=>{const a=v(r,1);return finite(a)&&a>=0?[{label:r[0]??'',v:a}]:[]})
    if(!data.length)return {panels,traces,note:'需要非负数值。'}
    const sorted=data.map(a=>a.v).sort((a,b)=>a-b),max=sorted[sorted.length-1]
    let gap=0,k=0;for(let i=1;i<sorted.length;i++)if(sorted[i]-sorted[i-1]>gap){gap=sorted[i]-sorted[i-1];k=i}
    category(data.map(a=>a.label),'x');p.ymin=0;p.ymax=max*1.08||1
    const bars=data.map((a,i)=>({points:rect(i-.3,i+.3,0,a.v)}))
    if(k>0&&sorted[k-1]>0&&gap>max*.45){
      const lower=sorted[k-1]+gap*.09,upper=sorted[k]-gap*.09
      p.rect=[.13,.16,.8,.30];p.ymax=lower
      panels.push({rect:[.13,.53,.8,.30],x:'',y:'上段（断轴）',xmin:p.xmin,xmax:p.xmax,xticks:p.xticks,hideX:true,ymin:upper,ymax:max*1.08})
      poly(name(1),0,bars.map((_,i)=>({points:rect(i-.3,i+.3,0,Math.min(data[i].v,lower))})),{legend:false})
      poly(name(1)+' 上段',0,data.flatMap((a,i)=>a.v>=upper?[{points:rect(i-.3,i+.3,upper,a.v)}]:[]),{panel:1,legend:false})
      p.y=style.ylabel+'（下段；省略 '+lower.toPrecision(3)+'–'+upper.toPrecision(3)+'）'
    }else poly(name(1),0,bars,{legend:false})
  }else if(id==='raincloud'){
    category(grouped.map(g=>g[0]),'x')
    const [lo,hi]=extent(grouped.flatMap(g=>g[1]));p.ymin=lo;p.ymax=hi
    grouped.forEach(([key,values],i)=>{
      const grid=range(lo,hi,80),dens=gaussianKde(values,grid),peak=Math.max(...dens)||1
      poly(key+' 密度',i,[{points:[[i-0.03,lo],...grid.map((y,j)=>[i-0.03-0.38*dens[j]/peak,y] as Point),[i-0.03,hi]]}],{opacity:0.52})
      const b=boxStats(values),x=i+0.10
      poly(key+' 四分位箱',i,[{points:rect(x-0.065,x+0.065,b.q1,b.q3)}],{opacity:0.25,legend:false})
      line(key+' 须/中位数',i,segments([[[x,b.min],[x,b.q1]],[[x,b.q3],[x,b.max]],[[x-0.065,b.median],[x+0.065,b.median]],[[x-0.035,b.min],[x+0.035,b.min]],[[x-0.035,b.max],[x+0.035,b.max]]]),{legend:false})
      if(resolvedChartOptions(style).showPoints)scatter(key+' 原始点',i,values.map((y,j)=>[i+0.24+((j*37%11)-5)*0.014,y]),{size:0.75})
      if(resolvedChartOptions(style).showMean)scatter(key+' 均值',i,[[i+0.10,mean(values)]],{symbol:'diamond',size:1.1,legend:false})
    })
  }else if(id==='joint-marginal'){
    const pts=pairs(),xx=pts.map(q=>q[0]),yy=pts.map(q=>q[1]),xb=extent(xx),yb=extent(yy)
    panels[0]={rect:[0.12,0.14,0.56,0.54],x:style.xlabel,y:style.ylabel,xmin:xb[0],xmax:xb[1],ymin:yb[0],ymax:yb[1]}
    panels.push({rect:[0.12,0.72,0.56,0.16],x:'',y:'频数',xmin:xb[0],xmax:xb[1],ymin:0,hideX:true},{rect:[0.72,0.14,0.22,0.54],x:'频数',y:'',ymin:yb[0],ymax:yb[1],xmin:0,hideY:true})
    scatter('配对观测',0,pts)
    const hist=(a:number[],b:[number,number],vertical:boolean)=>{
      const bins=resolvedChartOptions(style).histBins,w=(b[1]-b[0])/bins,c=sequence(bins).map(()=>0)
      a.forEach(z=>{const k=Math.max(0,Math.min(bins-1,Math.floor((z-b[0])/w)));c[k]++})
      return c.map((count,i)=>({points:vertical?rect(b[0]+i*w,b[0]+(i+1)*w,0,count):rect(0,count,b[0]+i*w,b[0]+(i+1)*w)}))
    }
    poly('X 边缘频数',0,hist(xx,xb,true),{panel:1,opacity:0.65})
    poly('Y 边缘频数',1,hist(yy,yb,false),{panel:2,opacity:0.65})
  }else if(id==='model-residual'){
    const xb=extent(numericRows.map(r=>v(r,0)!))
    panels[0]={rect:[0.13,0.45,0.80,0.39],x:'',y:style.ylabel,xmin:xb[0],xmax:xb[1],hideX:true}
    panels.push({rect:[0.13,0.14,0.80,0.22],x:style.xlabel,y:'实测 − 预测',xmin:xb[0],xmax:xb[1]})
    scatter(name(1),0,xy(1).filter((q):q is Point=>q!==null))
    line(name(2),1,xy(2))
    scatter('残差',2,numericRows.flatMap(r=>{const a=v(r,1),b=v(r,2);return finite(a)&&finite(b)?[[v(r,0)!,a-b] as Point]:[]}),{panel:1})
    line('零残差',3,[[xb[0],0],[xb[1],0]],{panel:1,dash:true,legend:false,color:style.seriesColors?.['零残差']??'#626A73'})
  }else if(id==='inset-zoom'){
    const x=numericRows.map(r=>v(r,0)!),lo=x[0]??0,hi=x[x.length-1]??1,cut=lo+(hi-lo)/3
    const zoom=numericRows.filter(r=>v(r,0)!<=cut)
    panels.push({rect:[0.54,0.24,0.35,0.29],x:'局部 X',y:'',xmin:lo,xmax:cut>lo?cut:lo+1,inset:true})
    sheet.columns.slice(1).forEach((key,i)=>{line(key,i,xy(i+1));if(!style.hiddenSeries?.includes(key))line(key+'（局部）',i,xy(i+1,zoom),{panel:1,legend:false,color:color(i,key)})})
  }else if(id==='ridge-density'){
    category(grouped.map(g=>g[0]),'y');p.ymax=Math.max(1,grouped.length)
    const [lo,hi]=extent(grouped.flatMap(g=>g[1]));p.xmin=lo;p.xmax=hi
    grouped.forEach(([key,values],i)=>{
      const grid=range(lo,hi,100),dens=gaussianKde(values,grid),peak=Math.max(...dens)||1
      const curve=grid.map((x,j)=>[x,i+0.76*dens[j]/peak] as Point)
      if(resolvedChartOptions(style).histMode!=='step')poly(key,i,[{points:[[lo,i],...curve,[hi,i]]}],{opacity:0.55})
      if(resolvedChartOptions(style).histDensity||resolvedChartOptions(style).histMode==='step')line(key+' 轮廓',i,curve,{legend:false})
    })
  }else if(id==='cluster-heatmap'){
    const matrix=rows.flatMap(r=>{const a=sheet.columns.slice(1).map((_,i)=>v(r,i+1));return a.length&&a.every(finite)?[{name:r[0]??'',a:a as number[]}]:[]})
    // Cap tree at 100 rows to avoid cubic UI work; never silently truncate.
    if(matrix.length>100)return {panels,traces,note:'完整行超过 100，请筛选数据后再进行平均连接聚类。'}
    type Node={ids:number[];h:number;left?:Node;right?:Node}
    let nodes:Node[]=matrix.map((_,i)=>({ids:[i],h:0}))
    const dist=(a:Node,b:Node)=>{let sum=0;for(const i of a.ids)for(const j of b.ids)sum+=Math.sqrt(matrix[i].a.reduce((s,x,k)=>s+(x-matrix[j].a[k])**2,0));return sum/(a.ids.length*b.ids.length)}
    while(nodes.length>1){let a=0,b=1,min=Infinity;for(let i=0;i<nodes.length;i++)for(let j=i+1;j<nodes.length;j++){const n=dist(nodes[i],nodes[j]);if(n<min){min=n;a=i;b=j}}
      const left=nodes[a],right=nodes[b];nodes=nodes.filter((_,i)=>i!==a&&i!==b);nodes.push({ids:[...left.ids,...right.ids],h:min,left,right})
    }
    const root=nodes[0],order=root?.ids??[],labels=order.map(i=>matrix[i].name),cols=sheet.columns.slice(1)
    panels[0]={rect:[0.35,0.17,0.53,0.66],x:style.xlabel,y:style.ylabel,xticks:cols,yticks:labels,xmin:-1,xmax:Math.max(1,cols.length),ymin:-1,ymax:Math.max(1,order.length)}
    panels.push({rect:[0.07,0.17,0.19,0.66],x:'距离',y:'',xmin:-(root?.h||1)*1.08,xmax:0,ymin:-1,ymax:Math.max(1,order.length),hideY:true})
    const flat=matrix.flatMap(r=>r.a),lo=flat.length?Math.min(...flat):0,hi=flat.length?Math.max(...flat):1
    poly('矩阵值',0,order.flatMap((r,i)=>matrix[r].a.map((z,j)=>({points:rect(j-0.5,j+0.5,i-0.5,i+0.5),color:hue((z-lo)/(hi-lo||1))}))),{legend:false})
    const branches:Point[][]=[]
    function walk(n:Node):number{if(!n.left||!n.right)return order.indexOf(n.ids[0]);const a=walk(n.left),b=walk(n.right);branches.push([[-n.left.h,a],[-n.h,a],[-n.h,b],[-n.right.h,b]]);return(a+b)/2}
    if(root)walk(root)
    line('平均连接聚类树',1,segments(branches),{panel:1,legend:false})
    // Discrete color scale with its own axes; same transform as cells.
    panels.push({rect:[0.90,0.17,0.025,0.66],x:'',y:'值',hideX:true,xmin:0,xmax:1,ymin:lo,ymax:hi===lo?lo+1:hi})
    poly('色标',0,sequence(32).map(i=>({points:rect(0,1,lo+(hi-lo||1)*i/32,lo+(hi-lo||1)*(i+1)/32),color:hue((i+0.5)/32)})),{panel:2,legend:false})
  }else if(id==='taylor-diagram'){
    const cols=sheet.columns.length
    const common=rows.map(r=>sequence(cols).map(i=>v(r,i))).filter(r=>r.every(finite)) as number[][]
    const obs=common.map(r=>r[0]),ref=sampleStd(obs)
    if(common.length<2||ref<=0)return {panels,traces,note:'至少需要两个共同完整样本，且实测标准差必须大于零。'}
    const points=sheet.columns.slice(1).flatMap((key,i)=>{const model=common.map(r=>r[i+1]),sd=sampleStd(model);if(sd<=0)return [];const r=Math.max(-1,Math.min(1,pearson(obs,model)));return [{key,sd,r}]})
    const max=1.15*Math.max(ref,...points.map(a=>a.sd))
    p.xmin=-max;p.xmax=max;p.ymin=0;p.ymax=max;p.equal=true
    const arc=(radius:number,center=0)=>range(0,Math.PI,100).map(a=>[center+radius*Math.cos(a),radius*Math.sin(a)] as Point)
    line('标准差参考弧',0,segments([0.25,0.5,0.75,1].map(k=>arc(max*k))),{dash:true,opacity:0.8,legend:false,color:style.seriesColors?.['标准差参考弧']??'#89939D'})
    line('相关系数射线',0,segments([-0.9,-0.5,0,0.5,0.9,1].map(r=>[[0,0],[max*r,max*Math.sqrt(1-r*r)]])),{dash:true,opacity:0.8,legend:false,color:style.seriesColors?.['相关系数射线']??'#9AA4AE'})
    line('中心化 RMSE 弧',2,segments([0.5,1,1.5].map(k=>arc(ref*k,ref).map(q=>q).filter(q=>q[0]>=-max&&q[0]<=max&&q[1]<=max))),{dash:true,opacity:0.5})
    scatter('实测参考',0,[[ref,0]],{symbol:'diamond'})
    points.forEach((a,i)=>scatter(a.key,i+1,[[a.sd*a.r,a.sd*Math.sqrt(1-a.r*a.r)]]))
  }else if(id==='forest-interval'){
    const data=rows.flatMap(r=>{const e=v(r,1),lo=v(r,2),hi=v(r,3);return finite(e)&&finite(lo)&&finite(hi)&&lo<=e&&e<=hi?[{key:r[0]??'',e,lo,hi}]:[]})
    category(data.map(a=>a.key),'y')
    line('区间',0,segments(data.map((a,i)=>[[a.lo,i],[a.hi,i]])))
    scatter('点估计',1,data.map((a,i)=>[a.e,i]),{symbol:'diamond'})
    line('零参考',2,[[0,p.ymin!],[0,p.ymax!]],{dash:true})
  }else if(id==='bland-altman'){
    const pts=pairs().map(([a,b])=>[(a+b)/2,a-b] as Point)
    scatter('配对差值',0,pts)
    if(pts.length){const xs=extent(pts.map(q=>q[0])),ys=pts.map(q=>q[1]),m=mean(ys),s=sampleStd(ys);p.xmin=xs[0];p.xmax=xs[1];horizontal('平均差',1,xs,m,false);if(pts.length>1){horizontal('上限 +1.96 SD',2,xs,m+1.96*s);horizontal('下限 −1.96 SD',2,xs,m-1.96*s)}}
  }else if(id==='ecdf'||id==='qq-normal'){
    grouped.forEach(([key,values],i)=>{
      const a=values.slice().sort((x,y)=>x-y)
      if(id==='ecdf'){const q:Point[]=[[a[0],0]];a.forEach((x,j)=>q.push([x,j/a.length],[x,(j+1)/a.length]));line(key,i,q);p.ymin=0;p.ymax=1}
      else {const q=a.map((y,j)=>[normQuantile((j+0.5)/a.length),y] as Point);scatter(key,i,q);if(a.length>1){const m=mean(a),s=sampleStd(a),lo=q[0][0],hi=q[q.length-1][0];line(key+' 正态参考',i,[[lo,m+s*lo],[hi,m+s*hi]],{dash:true,legend:false})}}
    })
  }else if(id==='waterfall-change'){
    category(rows.map(r=>r[0]??''),'x');let acc=0;const pos:Poly[]=[],neg:Poly[]=[],pts:(Point|null)[]=[]
    rows.forEach((r,i)=>{const x=v(r,1);if(!finite(x)){pts.push(null);return}const next=acc+x;(x>=0?pos:neg).push({points:rect(i-0.3,i+0.3,Math.min(acc,next),Math.max(acc,next))});pts.push([i,next]);acc=next})
    poly('增加',0,pos);poly('减少',1,neg);line('累计值',2,pts)
  }else if(id==='dumbbell'||id==='slope-graph'){
    const data=rows.flatMap(r=>{const a=v(r,1),b=v(r,2);return finite(a)&&finite(b)?[{name:r[0]??'',a,b}]:[]})
    if(id==='dumbbell'){category(data.map(a=>a.name),'y');line('配对连线',2,segments(data.map((a,i)=>[[a.a,i],[a.b,i]])),{opacity:0.55});scatter(name(1),0,data.map((a,i)=>[a.a,i]));scatter(name(2),1,data.map((a,i)=>[a.b,i]))}
    else{category([name(1),name(2)],'x');data.forEach((a,i)=>{line(a.name,i,[[0,a.a],[1,a.b]]);scatter(a.name+' 端点',i,[[0,a.a],[1,a.b]],{legend:false})})}
  }else if(id==='lollipop'){
    category(rows.map(r=>r[0]??''),'x');const pts=rows.flatMap((r,i)=>{const a=v(r,1);return finite(a)?[[i,a] as Point]:[]})
    line('数值线段',0,segments(pts.map(q=>[[q[0],0],q])),{opacity:0.6});scatter(name(1),1,pts)
  }else if(id==='control-chart'||id==='rolling-mean'||id==='step-response'){
    const a=xy(1),good=a.filter((q):q is Point=>q!==null)
    if(id==='step-response'){const q:(Point|null)[]=[];let prev:Point|null=null;for(const x of a){if(x===null){q.push(null);prev=null;continue}if(prev)q.push([x[0],prev[1]]);q.push(x);prev=x}line(name(1),0,q);line(name(2),1,xy(2))}
    else {line(name(1),0,a);scatter('原始点',0,good,{legend:false})
      if(id==='rolling-mean')line('三点后向移动平均',1,a.map((q,i):Point|null=>{const b=a.slice(i-2,i+1);return q&&i>=2&&b.length===3&&b.every(z=>z!==null)?[q[0],mean(b.map(z=>z![1]))]:null}))
      else if(good.length){const xs=extent(good.map(q=>q[0])),ys=good.map(q=>q[1]),m=mean(ys),s=sampleStd(ys);horizontal('样本均值',1,xs,m,false);if(good.length>1){horizontal('+3 SD',2,xs,m+3*s);horizontal('−3 SD',2,xs,m-3*s)}}
    }
  }else if(id==='normalized-stack'){
    category(rows.map(r=>r[0]??''),'x');p.ymin=0;p.ymax=105
    const bins:Poly[][]=sheet.columns.slice(1).map(()=>[])
    rows.forEach((r,i)=>{const a=bins.map((_,j)=>v(r,j+1));if(!a.every(x=>finite(x)&&x>=0))return;const total=a.reduce<number>((s,x)=>s+(x??0),0);if(total<=0)return;let y=0;a.forEach((x,j)=>{const z=y+100*(x??0)/total;bins[j].push({points:rect(i-0.33,i+0.33,y,z)});y=z})})
    bins.forEach((b,i)=>poly(name(i+1),i,b));horizontal('100% 参考',bins.length,[p.xmin!,p.xmax!],100)
  }
  for(let i=0;i<panels.length;i++){
    const q=panels[i],pts=traces.filter(t=>t.panel===i).flatMap(t=>[...(t.points??[]).filter((z):z is Point=>z!==null),...(t.polygons??[]).flatMap(z=>z.points)])
    if(pts.length){const x=extent(pts.map(z=>z[0])),y=extent(pts.map(z=>z[1]));q.xmin??=x[0];q.xmax??=x[1];q.ymin??=y[0];q.ymax??=y[1]}
  }
  return {panels,traces}
}

// Preserve panel topology while adapting single panels, equal-unit plots,
// scatter matrices and colourbar pairs to the actual paper dimensions.
export function layoutAdvancedModel(id: AdvancedId, model: Model, style: FigureStyle, width: number, height: number, labels: string[]): Model {
  const panels=model.panels
  if((id==='correlation-triangle'||id==='vector-scalar-field')&&panels.length===2){
    const p=panels[0]
    const ratio=id==='correlation-triangle'?1:(p.xmax!-p.xmin!)/(p.ymax!-p.ymin!)
    const rects=correlationTriangleRects(width,height,style,labels,ratio)
    panels.forEach((p,i)=>{p.rect=rects[i]})
  }else if(id==='scatter-matrix'&&panels.length>1){
    const n=Math.round(Math.sqrt(panels.length))
    const side=Math.min(width*.80,height*.77)
    const left=(width-side)/2, bottom=(height-side)/2
    const cell=side/n, gap=Math.min(12,cell*.12)
    panels.forEach((p,i)=>{const r=Math.floor(i/n),c=i%n
      p.rect=[(left+c*cell)/width,(bottom+(n-1-r)*cell)/height,(cell-gap)/width,(cell-gap)/height]
    })
  }else if(panels.length===1){
    const old=getLayoutViewport()
    setLayoutViewport(width,height,true)
    const p=panels[0]
    const g=cartesianLayout({...style,showXTicks:!p.hideX&&style.showXTicks!==false,showYTicks:!p.hideY&&style.showYTicks!==false},
      {legendItems:model.traces.filter(t=>t.legend!==false).length,xName:!!p.x,yName:!!p.y}).grid
    setLayoutViewport(old.width,old.height,true)
    const l=Math.min(g.left/width,.30),r=Math.min(g.right/width,.28),b=Math.min(g.bottom/height,.30),t=Math.min(g.top/height,.30)
    p.rect=[l,b,1-l-r,1-b-t]
  }
  return model
}

export function advancedOption(id:AdvancedId,sheet:Sheet,style:FigureStyle):EChartsOption{
  const view=getLayoutViewport()
  const model=layoutAdvancedModel(id,advancedModel(id,sheet,style),style,view.width,view.height,sheet.columns)
  const grid=model.panels.map(p=>{
    const [l,b,w,h]=p.rect
    if(p.equal && p.xmin!==undefined&&p.xmax!==undefined&&p.ymin!==undefined&&p.ymax!==undefined){
      const ratio=(p.xmax-p.xmin)/(p.ymax-p.ymin),width=Math.min(view.width*w,view.height*h*ratio),height=width/ratio
      return {left:view.width*l+(view.width*w-width)/2,top:view.height*(1-b-h),width,height,containLabel:false}
    }
    return {left:l*100+'%',top:(1-b-h)*100+'%',width:w*100+'%',height:h*100+'%',containLabel:false,show:p.inset??false,backgroundColor:'#fff',borderColor:'#888'}
  })
  const axes=(which:'x'|'y')=>model.panels.map((p,i)=>{
    const labels=which==='x'?p.xticks:p.yticks,hidden=which==='x'?p.hideX:p.hideY
    return {type:'value',gridIndex:i,name:which==='x'?p.x:p.y,nameLocation:'middle',nameGap:which==='x'?32:43,
      min:which==='x'?p.xmin:p.ymin,max:which==='x'?p.xmax:p.ymax,scale:true,
      ...(labels?{interval:1,minInterval:1,axisLabel:{formatter:(v:number)=>labels[Math.round(v)]??'',show:!hidden,fontSize:style.fontSize}}:{axisLabel:{show:!hidden,fontSize:style.fontSize}}),
      nameTextStyle:{fontSize:style.fontSize,fontFamily:style.fontFamily},axisTick:{show:!hidden},splitLine:{show:style.showGrid&&!hidden,lineStyle:{type:'dotted',color:'#ddd'}}}
  })
  const opacity=style.seriesOpacity/100
  const series=model.traces.map(t=>{
    const common={name:t.name,xAxisIndex:t.panel,yAxisIndex:t.panel,animation:false}
    // Omit id: presentation pipeline uses series name as stable style key.
    const base={name:common.name,xAxisIndex:common.xAxisIndex,yAxisIndex:common.yAxisIndex,animation:false}
    if(t.kind==='polygon'){
      const polygons=t.polygons??[]
      return {...base,type:'custom',silent:true,clip:true,z:2+t.panel*20,
        renderItem:(params:{dataIndex:number},api:{coord:(p:Point)=>number[]})=>{
          const polygon=polygons[params.dataIndex];if(!polygon)return
          const spec=resolveSeriesChartStyle(style,t.name,0)
          const own=style.seriesChartStyles?.[t.name]
          return {type:'polygon',shape:{points:polygon.points.map(p=>api.coord(p))},style:{fill:polygon.color??spec.color??t.color,stroke:own?.color??polygon.color??t.color,lineWidth:own?.lineType==='none'?0:(own?.lineWidth??0.5),lineDash:own?.lineType==='dashed'?[6,4]:own?.lineType==='dotted'?[2,3]:own?.lineType==='dashdot'?[8,3,2,3]:undefined,opacity:(spec.opacity??t.opacity??0.85)*opacity}}
        },data:polygons.map(p=>p.points.flat()),encode:{x:[],y:[]},itemStyle:{color:t.color}}
    }
    const spec=resolveSeriesChartStyle(style,t.name,0)
    const own=style.seriesChartStyles?.[t.name]??{}
    const lineType=own.lineType??(t.dash?'dashed':spec.lineType)
    const hidden=t.kind==='line'&&lineHidden(lineType,own.showLine??spec.showLine)
    const marker=spec.marker&&spec.marker!=='circle'?echartsMarker(spec.marker):(t.symbol??'circle')
    const showSymbol=t.kind==='scatter'||(own.marker!=null&&own.marker!=='none')||(hidden&&t.kind==='line')||(spec.marker!=='none'&&style.chartPreset==='markers')
    return {...base,type:t.kind,data:(t.points??[]).map(p=>p??[null,null]),symbol:hidden&&(!own.marker||own.marker==='none')?'circle':marker,symbolSize:(spec.markerSize??style.symbolSize)*(t.size??1),showSymbol,connectNulls:false,
      strokeDash:lineType,doubleStroke:lineType==='double'&&!hidden,arrowEnds:t.arrows,arrowHead:spec.arrowHead,arrowSize:spec.arrowSize,
      lineStyle:{color:spec.color||t.color,width:hidden?0:(own.lineWidth??spec.lineWidth??style.lineWidth),type:echartsDash(lineType),opacity:spec.opacity??t.opacity??1},itemStyle:{color:spec.markerFilled===false?'#ffffff':(spec.color||t.color),borderColor:spec.color||t.color,borderWidth:spec.markerFilled===false||spec.edge?1.4:0,opacity:spec.opacity??t.opacity??1},z:5+t.panel*20}
  })
  // Custom polygons do not automatically contribute all vertices to the axis extent.
  for(let i=0;i<model.panels.length;i++){
    const p=model.panels[i],pts=model.traces.filter(t=>t.panel===i).flatMap(t=>[...(t.points??[]).filter((q):q is Point=>q!==null),...(t.polygons??[]).flatMap(q=>q.points)])
    if(pts.length){const x=extent(pts.map(q=>q[0])),y=extent(pts.map(q=>q[1]));p.xmin??=x[0];p.xmax??=x[1];p.ymin??=y[0];p.ymax??=y[1]}
  }
  const legend=legendOption(style,{data:model.traces.filter(t=>t.legend!==false).map(t=>t.name)}) as Record<string,unknown>
  const plot=grid[0]
  if(style.showLegend&&!style.legendDrag&&style.legendPosition!=='top'&&style.legendPosition!=='right'&&plot&&typeof plot.top==='number'&&typeof plot.height==='number'&&plot.top+plot.height+78<view.height-36){
    legend.top=plot.top+plot.height+62
    legend.bottom=undefined
  }
  return {backgroundColor:'#fff',animation:false,title:{text:style.title,subtext:model.note??style.subtitle,left:'center',top:6,textStyle:{fontSize:style.titleSize,fontFamily:style.fontFamily}},
    legend,tooltip:{trigger:'item'},grid,xAxis:axes('x'),yAxis:axes('y'),series} as unknown as EChartsOption
}
