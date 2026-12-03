// Fixed synthetic three-bit supplier-selection research. No live data or hardware.
const COSTS = Object.freeze([2, 3, 5]);
const SIZE = 8;
const GRID = 16;
export function energy(index) {
  if (!Number.isInteger(index) || index < 0 || index >= SIZE) throw new RangeError('invalid basis state');
  const bits = COSTS.map((_, j) => (index >> j) & 1);
  return bits.reduce((s,b,j) => s + b*COSTS[j], 0) + 8*(bits.reduce((s,b)=>s+b,0)-2)**2;
}
export function evaluate(gamma, beta) {
  if (![gamma,beta].every(x => Number.isFinite(x) && x>=0 && x<=2*Math.PI)) throw new RangeError('invalid angle');
  const re = Array.from({length:SIZE},(_,i)=>Math.cos(gamma*energy(i))/Math.sqrt(SIZE));
  const im = Array.from({length:SIZE},(_,i)=>-Math.sin(gamma*energy(i))/Math.sqrt(SIZE));
  const c = Math.cos(beta), s = Math.sin(beta);
  for (let j=0;j<3;j++) for(let i=0;i<SIZE;i++) if ((i & (1<<j))===0) {
    const k=i|(1<<j), a=re[i], b=im[i], d=re[k], e=im[k];
    re[i]=c*a+s*e; im[i]=c*b-s*d;
    re[k]=c*d+s*b; im[k]=c*e-s*a;
  }
  const probabilities=re.map((v,i)=>v*v+im[i]*im[i]);
  const mass=probabilities.reduce((a,b)=>a+b,0);
  if (Math.abs(mass-1)>1e-12) throw new Error('normalization failed');
  return {probabilities, expectation:probabilities.reduce((a,p,i)=>a+p*energy(i),0)};
}
export function runHybridReference() {
  const energies=Array.from({length:SIZE},(_,i)=>energy(i));
  const optimum=Math.min(...energies), optimalStates=energies.flatMap((e,i)=>e===optimum?[i]:[]);
  let best={gamma:0,beta:0,...evaluate(0,0)};
  for(let g=0;g<GRID;g++) for(let b=0;b<GRID;b++) {
    const gamma=2*Math.PI*g/GRID,beta=Math.PI*b/GRID;
    const trial=evaluate(gamma,beta);
    if(trial.expectation<best.expectation-1e-12) best={gamma,beta,...trial};
  }
  return {schemaVersion:'npi.quantum-hybrid-reference.v1', syntheticOnly:true, simulationOnly:true,
    hardwareUsed:false, productionApproved:false, independentlyReplicated:false, quantumAdvantageDemonstrated:false,
    problem:'fixed-three-bit-select-two', gridEvaluations:GRID*GRID, optimum, optimalStates,
    uniformExpectation:evaluate(0,0).expectation, bestExpectation:best.expectation,
    optimalProbability:optimalStates.reduce((a,i)=>a+best.probabilities[i],0), gamma:best.gamma,beta:best.beta};
}
