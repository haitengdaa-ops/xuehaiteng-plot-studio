"""Independent equilibrium-only test. Not a mixed diffusion calibration."""
import numpy as np
from scipy.optimize import brentq
Q=np.array([.92525,.63683]); PL=np.array([3.3223,1.81]); d=np.array([6.9707e-6,6.9707e-6*.154])
def response(p):
    def pp(phi): return PL*np.expm1(phi/Q)
    phi=brentq(lambda z:np.sum(p/pp(z))-1,1e-15,2*np.max(Q)*np.log1p(sum(p)/min(PL)),xtol=1e-15)
    p0=pp(phi); x=p/p0; s=Q*p0/(PL+p0); ds=1-s/Q
    A=sum(x/s); q=x/A
    C=np.diag(q)+np.outer(q,q)*(sum(x*(1+ds)/s**2)/A-1/s[:,None]-1/s[None,:])
    return q,C

def main():
    min_eig=np.inf; max_sym=max_fd=max_relative=0.; cases=0
    for P in [.511325,.513,.55,.60]:
        for y in np.linspace(.01,.99,99):
            p=P*np.array([y,1-y]); q,C=response(p)
            h=1e-5; eye=np.eye(2)
            fd=np.column_stack([(response(p*np.exp(h*v))[0]-response(p*np.exp(-h*v))[0])/(2*h) for v in eye])
            min_eig=min(min_eig,np.linalg.eigvalsh(C)[0]); max_sym=max(max_sym,np.max(abs(C-C.T))); max_fd=max(max_fd,np.max(abs(C-fd)))
            L=np.diag(d)@C; max_relative=max(max_relative,abs(L[0,1]-L[1,0])/max(abs(L[0,1]),abs(L[1,0]))); cases+=1
    print(f'states={cases}, min_eigenvalue={min_eig:.12g} mol/kg, max_sym_error={max_sym:.12g}, max_fd_error={max_fd:.12g} mol/kg, max_relative_L_asymmetry={max_relative:.12g}')
    q,C=response(np.array([.511325/2]*2)); print('q=',q,'\nC=',C,'\nD C=',np.diag(d)@C)
    assert min_eig>0 and max_sym<1e-14 and max_fd<1e-8
if __name__=='__main__': main()
