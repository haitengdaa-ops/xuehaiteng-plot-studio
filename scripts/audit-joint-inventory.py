"""Conditional joint inventory support bounds, not calibration or simulation."""
import argparse,csv,zipfile,xml.etree.ElementTree as ET
from pathlib import Path
import numpy as np
from scipy.optimize import brentq
p=argparse.ArgumentParser();p.add_argument('--workbook',type=Path,required=True);p.add_argument('--out',type=Path,required=True);args=p.parse_args()
M=3316.28; G=253.32e-6*1e6*24465/(8.314462618*298.15); W=.675*24465; Q=np.array([.92525,.63683]); PL=np.array([3.3223,1.81]); p0=.511325
ns={'m':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}; data={}; t=np.arange(1,18001)
with zipfile.ZipFile(args.workbook) as z:
 names=[s.attrib['name'] for s in ET.fromstring(z.read('xl/workbook.xml')).find('m:sheets',ns)]
 for i,name in enumerate(names,1):
  records={}
  for row in ET.fromstring(z.read(f'xl/worksheets/sheet{i}.xml')).findall('m:sheetData/m:row',ns):
   if row.attrib['r']=='1':continue
   d={}
   for cell in row:
    v=cell.find('m:v',ns)
    if v is not None and v.text is not None and cell.attrib.get('t') not in ('s','str','inlineStr'):d[cell.attrib['r'].rstrip('0123456789')]=float(v.text)
   if 'A' in d:records[int(d['A'])]=d
  assert sorted(records)==list(range(1,18002))
  x=np.array([[records[j][k] for k in ('C','D','F')] for j in t]); I=np.cumsum(x[:,0]/60); C=M-np.cumsum(x[:,2]*x[:,1]/6000); N=np.cumsum(x[:,2]*(1-x[:,1]/100)/60)
  assert np.all(I>0) and np.all(C>0) and np.all(N>=-1e-9)
  data[name]=(I,C,N)
L0=max(np.max(N/I) for I,C,N in data.values()); Lf=max(np.max((N+np.maximum(0,G*p0-C))/I) for I,C,N in data.values())
def caps(P,kind):
 if kind=='saturation':return W*Q
 if kind=='EL':return W*Q*P/(PL+P)
 if kind=='IAST_outer':
  phi=max(Q*np.log1p(P/PL));return W*Q*(-np.expm1(-phi/Q))
 raise ValueError(kind)
def upper(P,kind):
 B=caps(P,kind); g=G*P
 result=[]
 for name,(I,C,N) in data.items():
  nmax=np.minimum(g+max(B)-C,B[1]*(1+g/min(B)-C/B[0]))
  u=(N+nmax)/I; j=np.argmin(u);result.append((float(u[j]),name,int(t[j]),float(np.max(C-g-B[0]))))
 return min(result),max(r[3] for r in result)
rows=[]
for kind in ('saturation','EL','IAST_outer'):
 for P in (.511325,.513,.531325,.55,.60,.75,1.):
  (H,name,ts,_),ex=upper(P,kind)
  rows.append(dict(model=kind,pressure_cap_MPa=P,eta_lower=L0,eta_lower_floor=Lf,eta_upper=H,limiting_case=name,limiting_t_s=ts,C_overcap_mL=max(0,ex),feasible_without_floor=bool(H>=L0 and ex<=0),feasible_with_floor=bool(H>=Lf and ex<=0)))
 for L in (L0,Lf):
  fun=lambda P: min(upper(P,kind)[0][0]-L,-upper(P,kind)[1]/M)
  root=p0 if fun(p0)>=0 else brentq(fun,p0,10)
  print(kind,'eta',L,'Pmin',root,'H',upper(root,kind))
with args.out.open('w',newline='') as f:
 w=csv.DictWriter(f,fieldnames=rows[0]);w.writeheader();w.writerows(rows)
for r in rows: print(r)
