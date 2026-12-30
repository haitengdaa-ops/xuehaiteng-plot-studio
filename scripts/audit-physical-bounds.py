"""Necessary physical bounds only; no fitting, no production model mutation.
Run from repository root: python scripts/audit-physical-bounds.py
Requires NumPy and SciPy. Reads archived 4-minute experimental samples.
"""
from pathlib import Path
import json
import numpy as np
from scipy.linalg import eigh
from scipy.integrate import cumulative_trapezoid
from scipy.optimize import brentq

ROOT = Path(__file__).resolve().parents[1]
raw = json.loads((ROOT/"src/data/n2ecbmV3.json").read_text())
b, f = raw["paramsB1"], raw["fixed"]
d, beta, M = b["d_m_eff_s_inv"], b["beta"], f["MINF_mL"]
P0, VM, MC = f["P0_abs_Pa"]/1e6, f["VM_mL_mol"], f["MC_kg"]
VG, RT = f["VG_mL"]*1e-6, 8.314462618*f["T_K"]
QL = np.array([f["QL4_mol_kg"], f["QL2_mol_kg"]])
PL = np.array([f["PL4_MPa"], f["PL2_MPa"]])
Mmicro = beta*MC*VM*QL[0]*P0/(PL[0]+P0)
free0 = P0*1e6*VG/RT*VM

def modes(n):
    f = np.cbrt(np.arange(n+1)/n)
    w = np.diff(f**3)
    c = np.cbrt((f[:-1]**3+f[1:]**3)/2)
    g = 3*f[1:-1]**2/np.diff(c)
    K = np.zeros((n,n))
    for i,v in enumerate(g):
        K[i,i]+=v; K[i+1,i+1]+=v
        K[i,i+1]-=v; K[i+1,i]-=v
    K[-1,-1]+=3/(1-c[-1])
    lam,U = eigh(K/np.sqrt(w[:,None]*w[None,:]))
    a=(U.T@np.sqrt(w))**2
    assert np.all(lam>0) and abs(a.sum()-1)<1e-12
    return lam,a

lam,a = modes(5)
def survival(t,d,lam=lam,a=a):
    return np.sum(a*np.exp(-d*t*lam))
def bound(t,d=d):
    return Mmicro*survival(t,d)

print("modes",lam.tolist(),a.tolist())
for n in (5,10,20,40,80,160):
    l,w=modes(n)
    print("radial_bound",n,Mmicro*survival(18000,d,l,w))
k=np.arange(1,5001)
print("sphere_bound",Mmicro*survival(18000,d,np.pi**2*k*k,6/(np.pi**2*k*k)))

for name,c in raw["cases"].items():
    t=np.asarray(c["tMin"],float); r=np.asarray(c["rExp"],float)
    remain=M*(1-r); sec=t*60
    need=np.array([0 if ri>=Mmicro else brentq(lambda x:bound(ti,x)-ri,1e-12,1e-3,xtol=1e-16) for ti,ri in zip(sec[1:],remain[1:])])
    i=np.argmax(need)+1
    violation=np.array([bound(ti)-ri for ti,ri in zip(sec,remain)])
    print(json.dumps(dict(case=name,necessary_dm=need[i-1],time_min=t[i],ratio=need[i-1]/d,max_violation_pp=max(0,violation.max()/M*100))))
    if name not in ("sin120","ld120","ld100"): continue
    qi=np.array(c["qIn"]); qo=np.array(c["qMixExp"]); y=np.array(c["ch4Exp"])/100
    vi=cumulative_trapezoid(qi,t,initial=0)
    vn1=cumulative_trapezoid(qo*(1-y),t,initial=0)
    vn2=cumulative_trapezoid(qo,t,initial=0)-M*r
    for tag,vn in [("composition",vn1),("recovery",vn2)]:
        for pmax in [P0,.513,.55,.60]:
            # CONDITIONAL: all gas volume-weighted pressure >=P0 and all local
            # partial pressures <=pmax throughout; common volume bases and no unmetered N2.
            cap=pmax*1e6*VG/RT*VM+MC*VM*QL[1]*pmax/(PL[1]+pmax)
            lo=(vn+np.maximum(0,free0-remain))[1:]/vi[1:]
            hi=(vn+cap)[1:]/vi[1:]
            print(json.dumps(dict(case=name,method=tag,pmax=pmax,eta_min=lo.max(),eta_max=hi.min(),t_min=t[1:][lo.argmax()],t_max=t[1:][hi.argmin()])))

def el(p):
    u=p/PL
    return QL*u/(1+u.sum())
def iast(p):
    if (p==0).any():return QL*p/(PL+p)
    def pure(phi):return PL*np.expm1(phi/QL)
    phi=brentq(lambda phi:np.sum(p/pure(phi))-1,1e-14,np.max(QL)*np.log1p(p.sum()/PL.min())*2,xtol=1e-15)
    pp=pure(phi); x=p/pp
    return x/np.sum(x/(QL*pp/(PL+pp)))
for P in [P0,.513,.55,.60]:
    diff=np.array([(iast(P*np.array([y,1-y]))-el(P*np.array([y,1-y])))*MC*VM for y in np.linspace(0,1,101)])
    print("equilibrium_only",P,diff.min(axis=0).tolist(),diff.max(axis=0).tolist())
