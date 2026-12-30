"""Conditional fixed-Fick necessary bounds from recovered displacement data; no fitting."""
import argparse, csv, hashlib, zipfile
from pathlib import Path
import xml.etree.ElementTree as ET
import numpy as np
from scipy.linalg import eigh
p=argparse.ArgumentParser(); p.add_argument('--workbook',type=Path,required=True); p.add_argument('--out',type=Path,required=True); args=p.parse_args()
M=3316.28; Mads=2037.97
tracks={'A':(1.5533e-5,.9899),'B1':(6.9707e-6,.6678)}
n=5; f=np.cbrt(np.arange(n+1)/n); w=np.diff(f**3); c=np.cbrt((f[:-1]**3+f[1:]**3)/2); K=np.zeros((n,n))
for i,v in enumerate(3*f[1:-1]**2/np.diff(c)):
    K[i,i]+=v; K[i+1,i+1]+=v; K[i,i+1]-=v; K[i+1,i]-=v
K[-1,-1]+=3/(1-c[-1]); lam,U=eigh(K/np.sqrt(w[:,None]*w[None,:])); a=(U.T@np.sqrt(w))**2
assert np.all(lam>0) and abs(a.sum()-1)<1e-12
S=lambda x: np.exp(-np.asarray(x)[...,None]*lam)@a
ns={'m':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}; results=[]
print('sha256',hashlib.sha256(args.workbook.read_bytes()).hexdigest())
with zipfile.ZipFile(args.workbook) as z:
    names=[s.attrib['name'] for s in ET.fromstring(z.read('xl/workbook.xml')).find('m:sheets',ns)]
    for i,name in enumerate(names,1):
        records={}
        for row in ET.fromstring(z.read(f'xl/worksheets/sheet{i}.xml')).findall('m:sheetData/m:row',ns):
            if row.attrib['r']=='1': continue
            d={}
            for cell in row:
                v=cell.find('m:v',ns)
                if v is not None and v.text is not None and cell.attrib.get('t') not in ('s','str','inlineStr'): d[cell.attrib['r'].rstrip('0123456789')]=float(v.text)
            if 'A' in d: records[int(d['A'])]=d
        assert sorted(records)==list(range(1,18002))
        fC=np.array([records[t]['F']*records[t]['D']/100/60 for t in range(1,18001)])
        R=np.r_[0.,np.cumsum(fC)/M]; assert np.isfinite(R).all() and np.all((R>=0)&(R<1))
        for track,(d,beta) in tracks.items():
            t=np.arange(1,18001,dtype=float); rem=M*(1-R[1:]); target=rem/(beta*Mads)
            lo=np.zeros_like(t); hi=np.full_like(t,10.); assert np.all(S(hi)<target)
            for _ in range(55):
                mid=(lo+hi)/2; cond=S(mid)>target; lo=np.where(cond,mid,lo); hi=np.where(cond,hi,mid)
            rate=np.where(target<1,(lo+hi)/2/t,0.); j=int(np.argmax(rate))
            survival=S(d*t); violation=beta*Mads*survival-rem; k=int(np.argmax(violation)); positive=np.where(violation>0)[0]; bmax=rem/(Mads*survival); m=int(np.argmin(bmax))
            record=dict(case=name,track=track,rate_lower_s_inv=rate[j],t_strongest_s=int(t[j]),rate_ratio=rate[j]/d,R300=R[-1],endpoint_rate_lower_s_inv=rate[-1],max_violation_pp=max(0.,100*violation[k]/M),first_violation_s=int(t[positive[0]]) if positive.size else '',fixed_d_beta_upper=min(1.,bmax[m]),fixed_d_beta_time_s=int(t[m]));results.append(record); print(record)
with args.out.open('w',newline='') as f:
    out=csv.DictWriter(f,fieldnames=results[0]);out.writeheader();out.writerows(results)
