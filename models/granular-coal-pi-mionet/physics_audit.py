"""Independent diagnostics for saved predictions; no retraining or checkpoint modification."""
import numpy as np

def outlet_audit(t_s, y, recovery, q_ml_min, inventory_ml=3316.28):
    t, y, r, q = map(lambda a: np.asarray(a, dtype=float), (t_s,y,recovery,q_ml_min))
    if any(a.ndim != 1 or a.shape != t.shape or not np.isfinite(a).all() for a in (t,y,r,q)):
        raise ValueError("All inputs must be finite one-dimensional aligned arrays.")
    if len(t)<2 or t[0]!=0 or np.any(np.diff(t)<=0) or inventory_ml<=0:
        raise ValueError("Invalid time grid or inventory.")
    flux=q*y/(60*inventory_ml)
    integral=np.r_[0.,np.cumsum((flux[1:]+flux[:-1])*np.diff(t)/2)]
    return dict(initial_y=float(y[0]), initial_R=float(r[0]),
        max_outlet_balance_abs=float(np.max(np.abs(r-integral))),
        final_outlet_balance_abs=float(abs(r[-1]-integral[-1])),
        max_recovery_decrease=float(np.max(np.maximum(0,-np.diff(r)))),
        bound_violation=float(max(0.,-y.min(),y.max()-1,-r.min(),r.max()-1,-q.min())))

def conservative_recovery(t_s, y, q_ml_min, inventory_ml=3316.28):
    """Candidate readout on an ordered grid; do not substitute for existing trained outputs."""
    t,y,q=map(lambda a:np.asarray(a,dtype=float),(t_s,y,q_ml_min))
    if t.ndim!=1 or t.shape!=y.shape or t.shape!=q.shape or len(t)<2 or not all(np.isfinite(a).all() for a in (t,y,q)) or t[0]!=0 or np.any(np.diff(t)<=0) or np.any((y<0)|(y>1)) or np.any(q<0) or inventory_ml<=0:
        raise ValueError("Invalid physical inputs.")
    flux=q*y/(60*inventory_ml)
    return np.r_[0.,np.cumsum((flux[1:]+flux[:-1])*np.diff(t)/2)]

def field_bounds_audit(y, qm):
    """Bounds and initial-condition errors only; NOT PDE residual validation."""
    y,qm=np.asarray(y,dtype=float),np.asarray(qm,dtype=float)
    if y.shape!=qm.shape or y.ndim!=2 or not y.size or not np.isfinite(y).all() or not np.isfinite(qm).all():
        raise ValueError("Invalid aligned (time, space) fields.")
    return dict(initial_y_error=float(np.max(abs(y[0]-1))),initial_qm_error=float(np.max(abs(qm[0]-1))),
        y_bound_violation=float(max(0.,-y.min(),y.max()-1)),qm_bound_violation=float(max(0.,-qm.min(),qm.max()-1)),
        max_local_readsorption=float(np.max(np.maximum(0,np.diff(qm,axis=0)))) if len(qm)>1 else 0.)
