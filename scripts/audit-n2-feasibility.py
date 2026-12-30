"""Joint necessary N2 feasibility; no fitting. Requires NumPy and SciPy."""
import argparse,csv,zipfile,xml.etree.ElementTree as ET
from pathlib import Path
import numpy as np
from scipy.linalg import eigh
from scipy.optimize import brentq
p=argparse.ArgumentParser();p.add_argument('--workbook',type=Path,required=True);p.add_argument('--out',type=Path,required=True);args=p.parse_args()
M=3316.28; G=253.32e-6*1e6*24465/(8.314462618*298.15); Q=.675*24465*.63683; PL=1.81
tracks={'A':(2.46182517e-4,.9899,.98041),'B1':(1.0734878e-6,.6678,.83558)}
n=5; f=np.cbrt(np.arange(n+1)/n); w=np.diff(f**3); c=np.cbrt((f[:-1]**3+f[1:]**3)/2); K=np.zeros((n,n))
for i,v in enumerate(3*f[1:-1]**2/np.diff(c)):
    K[i,i]+=v;K[i+1,i+1]+=v;K[i,i+1]-=v;K[i+1,i]-=v
K[-1,-1]+=3/(1-c[-1]); lam,U=eigh(K/np.sqrt(w[:,None]*w[None,:])); a=(U.T@np.sqrt(w))**2
uptake=lambda z:-np.expm1(-np.asarray(z)[...,None]*lam)@a
ns={'m':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'};data={};t=np.arange(1,18001,dtype=float)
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
        x=np.array([[records[j][k] for k in ('C','D','F')] for j in range(1,18001)])
        I=np.cumsum(x[:,0]/60);C=np.cumsum(x[:,2]*x[:,1]/6000);N=np.cumsum(x[:,2]*(1-x[:,1]/100)/60)
        assert np.all(I>0) and np.all(C<M) and np.all(N>=-1e-9)
        data[name]=(I,C,N)
out=[]
for floor in (False,True):
    L=max(float(np.max((N+(np.maximum(0,G*.511325-(M-C)) if floor else 0))/I)) for I,C,N in data.values())
    for track,(d0,b,k) in tracks.items():
        def H(P,d):
            B=Q*P/(PL+P); cap=G*P+B*((1-b)*(-np.expm1(-k*t))+b*(np.ones_like(t) if np.isinf(d) else uptake(d*t)))
            return min(float(np.min((N+cap)/I)) for I,C,N in data.values())
        Pinf=brentq(lambda P:H(P,np.inf)-L,.01,10);P0=brentq(lambda P:H(P,d0)-L,.01,10)
        for P in (.513,.531325,.55,.60,.75,1.):
            if H(P,np.inf)<=L:dmin=float('inf')
            elif H(P,0)>=L:dmin=0.
            else:dmin=10**brentq(lambda ld:H(P,10**ld)-L,-15,1)
            out.append(dict(pressure_floor=floor,track=track,Pmax_MPa=P,eta_lower=L,eta_upper_at_original_dN=H(P,d0),eta_upper_instant=H(P,np.inf),dN_lower_s_inv=dmin,ratio_to_original=dmin/d0,cap_threshold_instant=Pinf,cap_threshold_original=P0))
with args.out.open('w',newline='') as f:
    w=csv.DictWriter(f,fieldnames=out[0]);w.writeheader();w.writerows(out)
