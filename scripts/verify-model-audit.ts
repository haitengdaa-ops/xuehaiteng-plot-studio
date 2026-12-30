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
  // Fixed outlet conductance, three axial grids and an independent temporal refinement.
  // Optional selectors: --case=cp --track=B1. Without selectors: all 8 cases and both tracks.
  const caseArg=process.argv.find(x=>x.startsWith('--case='))?.slice(7)
  const trackArg=process.argv.find(x=>x.startsWith('--track='))?.slice(8)
  if(caseArg&&!N2_CASE_IDS.some(id=>id===caseArg))throw new Error('Unknown case')
  if(trackArg&&trackArg!=='A'&&trackArg!=='B1')throw new Error('Unknown track')
  const gap=(x:number[],y:number[])=>Math.max(...x.map((v,i)=>Math.abs(v-y[i])))
  const metric=(x:number[],y:number[])=>{const mean=x.reduce((a,b)=>a+b,0)/x.length;const ss=x.reduce((a,b)=>a+(b-mean)**2,0);return ss?1-x.reduce((a,b,i)=>a+(b-y[i])**2,0)/ss:null}
  for(const id of N2_CASE_IDS.filter(id=>!caseArg||caseArg===id))for(const [track,params] of [['A',N2_PARAMS_A],['B1',N2_PARAMS_B1]] as const){
    if(trackArg&&trackArg!==track)continue
    const s=N2_CASES[id],base={tMin:s.tMin,qIn:s.qIn,ch4Exp:s.ch4Exp,rExp:s.rExp,params}
    const outputs=[]
    for(const [nx,maxStep,rtol] of [[24,.1,1e-3],[12,.1,1e-3],[48,.1,1e-3],[24,.05,2.5e-4]]){
      const a=solveN2Ecbm({...base,nx,maxStep,rtol})
      outputs.push(a)
      console.log(JSON.stringify({type:'run',id,track,nx,maxStep,rtol,r2Ch4:a.r2Ch4,r2R:a.r2R,rmse:a.rmse,mbCh4:a.mbCh4,mbN2:a.mbN2,acceptedSteps:a.acceptedSteps,Rfinal:a.rSim.at(-1),ch4Pct:a.ch4Pct,rSim:a.rSim}))
    }
    const [a,b,c,d]=outputs
    console.log(JSON.stringify({type:'convergence',id,track,archiveR2Ch4:metric(s.ch4Exp,track==='A'?s.ch4A:s.ch4B1),archiveR2R:metric(s.rExp,track==='A'?s.rA:s.rB1),space12to24Ch4pp:gap(b.ch4Pct,a.ch4Pct),space24to48Ch4pp:gap(a.ch4Pct,c.ch4Pct),space12to24Rpp:100*gap(b.rSim,a.rSim),space24to48Rpp:100*gap(a.rSim,c.rSim),timeGapCh4pp:gap(a.ch4Pct,d.ch4Pct),timeGapRpp:100*gap(a.rSim,d.rSim)}))
  }
}
