"""R03c: isolated pure-gas kinetic response; not experimental calibration.
Run from any directory: python scripts/audit-pure-gas-kinetics.py
Dependencies: NumPy, SciPy. No full bed simulation or parameter fitting.
"""
import json
from pathlib import Path
import numpy as np
from scipy.linalg import eigh
from scipy.optimize import brentq
from scipy.integrate import quad
root=Path(__file__).resolve().parents[1]
raw=json.loads((root/"src/data/n2ecbmV3.json").read_text())
n=5
f=np.cbrt(np.arange(n+1)/n); w=np.diff(f**3)
c=np.cbrt((f[:-1]**3+f[1:]**3)/2)
K=np.zeros((n,n))
for i,v in enumerate(3*f[1:-1]**2/np.diff(c)):
    K[i,i]+=v; K[i+1,i+1]+=v; K[i,i+1]-=v; K[i+1,i]-=v
K[-1,-1]+=3/(1-c[-1])
lam,U=eigh(K/np.sqrt(w[:,None]*w[None,:]))
a=(U.T@np.sqrt(w))**2
A1=float(a@(1/lam)); A2=float(a@(1/lam**2))
assert np.all(lam>0) and np.isclose(a.sum(),1,atol=1e-12)
print("geometry",json.dumps(dict(lam=lam.tolist(),weights=a.tolist(),A1=A1,A2=A2)))
for track in ("A","B1"):
    b=raw["params"+track]
    k=b["k_a_s_inv"]; beta=b["beta"]; dc=b["d_m_eff_s_inv"]
    for gas,d in (("CH4",dc),("N2",dc*b["r_n2"])):
        S=lambda t: float(a@np.exp(-lam*d*t))
        rates=np.r_[k,d*lam]; weights=np.r_[1-beta,beta*a]
        T=60.
        lag=lambda t: float(weights@(-np.expm1(-rates*t)/(rates*T)))
        # Synthetic unit ramp with exact modal solution; numerical ramp integration,
        # exact infinite tail. Tests mathematical inversion only.
        area=quad(lag,0,T,epsabs=1e-10)[0]+float(weights@(-np.expm1(-rates*T)/(rates*T)/rates))
        recovered=beta*A1/(area-(1-beta)/k)
        relative_error=abs(recovered/d-1)
        assert relative_error<1e-10
        row=dict(track=track,gas=gas,d_s_inv=d,mean_micro_min=A1/d/60,
                 mean_total_min=area/60,
                 t50_min=brentq(lambda t:S(t)-.5,0,1e8)/60,
                 t95_min=brentq(lambda t:S(t)-.05,0,1e8)/60,
                 t99_min=brentq(lambda t:S(t)-.01,0,1e8)/60,
                 residual_micro_300min=S(18000),
                 omitted_micro_lag_fraction_300min=float((a/lam)@np.exp(-lam*d*18000)/A1),
                 ramp_recovered_d_s_inv=recovered,ramp_relative_error=relative_error)
        print(json.dumps(row))
