"""Synthetic checks of reciprocal matrix response, not calibration."""
import numpy as np
from scipy.linalg import eigh,expm
from scipy.optimize import brentq
Q=np.array([.92525,.63683]); PL=np.array([3.3223,1.81]); p=np.array([.511325/2]*2)
phi=brentq(lambda z:np.sum(p/(PL*np.expm1(z/Q)))-1,1e-15,1.,xtol=1e-15)
pp=PL*np.expm1(phi/Q); x=p/pp; s=Q*pp/(PL+pp); ds=1-s/Q; q=x/(x/s).sum()
C=np.diag(q)+np.outer(q,q)*(np.sum(q*(1+ds)/s**2)-1/s[:,None]-1/s[None,:])
e,U=eigh(C); Csqrt=(U*np.sqrt(e))@U.T; Cinvsqrt=(U/np.sqrt(e))@U.T
L0=1e-7*np.array([[4.,-.4],[-.4,1.]])
b=np.array([0.,.001]); w=np.linalg.solve(L0,b); v=np.array([-w[1],w[0]])/np.linalg.norm(w)
A1=.0668119178866757; beta=.6678; ka=.83558
for alpha in (1e-7,5e-7):
 L=np.outer(b,b)/(w@b)+alpha*np.outer(v,v); D=L@np.linalg.inv(C); B=Cinvsqrt@L@Cinvsqrt
 T=(1-beta)/ka*np.eye(2)+beta*A1*np.linalg.inv(D)
 assert np.all(np.linalg.eigvalsh(L)>0) and np.allclose(L@w,b,rtol=1e-12,atol=1e-15)
 assert np.allclose(D,Csqrt@B@Cinvsqrt,rtol=1e-12,atol=1e-15)
 assert np.allclose(T@b,(1-beta)/ka*b+beta*A1*C@w)
 assert np.allclose(np.linalg.solve(C,T),np.linalg.solve(C,T).T)
 print('alpha',alpha,'L=',L.tolist(),'D eigenvalues',np.linalg.eigvalsh(B).tolist(),'lag', (T@b).tolist())
 Binputs=.001*np.eye(2); lag=T@Binputs
 W=np.linalg.solve(C,lag-(1-beta)/ka*Binputs)/(beta*A1)
 reconstructed=Binputs@np.linalg.inv(W)
 print('two-column relative reconstruction error',np.linalg.norm(reconstructed-L)/np.linalg.norm(L))
L=1e-7*np.eye(2); D=L@np.linalg.inv(C); E=expm(-D*10.06126895*1000.)
print('C',C.tolist(),'counterexample L',L.tolist(),'D',D.tolist(),'propagator t=1000 s mode1',E.tolist()); assert E[0,1]<0 and E[1,0]<0
