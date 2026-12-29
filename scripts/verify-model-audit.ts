import assert from 'node:assert/strict'
import { solveN2Ecbm, tvdFace, validateN2Input } from '../src/lib/n2ecbmSolver.ts'
import { N2_PARAMS_A,N2_PARAMS_B1,N2_CASES,N2_CASE_IDS } from '../src/data/n2ecbmV3Data.ts'
import { monteCarloWinrate } from '../src/engine/monteCarlo.ts'
import { evaluateGeneral } from '../src/engine/generalEval.ts'
import { fisherJenks1d } from '../src/engine/fisherJenks.ts'
const close=(a:number,b:number,tol=1e-10)=>assert.ok(Math.abs(a-b)<=tol,`${a} != ${b}`)
close(tvdFace(new Float64Array([.1,.8,.9]),[true,true])[1],.8875)
close(tvdFace(new Float64Array([.9,.8,.1]),[false,false])[0],.8875)
assert.deepEqual(monteCarloWinrate([[1,1],[1,1]],100,42),[50,50])
assert.deepEqual(monteCarloWinrate([[1,1],[1,1]],100,42,[1,.1]),[100,0])
assert.deepEqual(evaluateGeneral(['a','b'],['x'],[[1],[1]],[1],'critic').ranks.map(x=>x.rank),[1,1])
assert.throws(()=>fisherJenks1d([1,1,1],2))
const input={tMin:[0,.02,.05],qIn:[0,60,60],ch4Exp:[100,99,98],rExp:[0,.0001,.0002],params:N2_PARAMS_B1,nx:6,maxStep:.05}
assert.throws(()=>validateN2Input({...input,params:{...input.params,beta:2}}))
const quick=solveN2Ecbm(input)
assert.equal(quick.ch4Pct[0],100)
assert.ok(quick.mbCh4<=1e-8 && quick.mbN2<=1e-8)
close(quick.retainedN2Ml+quick.producedN2Ml,quick.injectedN2Ml,1e-7)
assert.ok(Math.abs(quick.initialCh4Ml-3316.28)<.05)
const zero=solveN2Ecbm({...input,qIn:[0,0,0]})
assert.ok(zero.ch4Pct.every(x=>Math.abs(x-100)<1e-8))
assert.ok(zero.rSim.every(x=>Math.abs(x)<1e-8))
console.log('Model audit smoke checks passed')
if(process.argv.includes('--full')){
  // Explicit opt-in: 8 cases × 2 tracks × 3 discretizations. Record metrics, never claim convergence from R² alone.
  for(const id of N2_CASE_IDS)for(const [track,params] of [['A',N2_PARAMS_A],['B1',N2_PARAMS_B1]] as const){
    const s=N2_CASES[id],base={tMin:s.tMin,qIn:s.qIn,ch4Exp:s.ch4Exp,rExp:s.rExp,params}
    const a=solveN2Ecbm({...base,nx:24,maxStep:.1,rtol:1e-3})
    const b=solveN2Ecbm({...base,nx:24,maxStep:.05,rtol:2.5e-4})
    const c=solveN2Ecbm({...base,nx:48,maxStep:.05,rtol:2.5e-4})
    const gap=(x:number[],y:number[])=>Math.max(...x.map((v,i)=>Math.abs(v-y[i])))
    console.log(JSON.stringify({id,track,r2Ch4:c.r2Ch4,r2R:c.r2R,rmse:c.rmse,mbCh4:c.mbCh4,mbN2:c.mbN2,timeGapCh4:gap(a.ch4Pct,b.ch4Pct),spaceGapCh4:gap(b.ch4Pct,c.ch4Pct),timeGapR:gap(a.rSim,b.rSim),spaceGapR:gap(b.rSim,c.rSim)}))
  }
}
