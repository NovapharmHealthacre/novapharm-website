// Fixed synthetic reference only. No input of real audio, GPU execution, network or model invocation.
export function runSpeechReference(){
 const fixtures=[
  {id:"exact",reference:["alpha","beta","gamma","delta"],hypothesis:["alpha","beta","gamma","delta"]},
  {id:"substitution",reference:["alpha","beta","gamma","delta"],hypothesis:["alpha","theta","gamma","delta"]},
  {id:"deletion",reference:["alpha","beta","gamma","delta"],hypothesis:["alpha","gamma","delta"]},
  {id:"insertion",reference:["alpha","beta","gamma","delta"],hypothesis:["alpha","beta","extra","gamma","delta"]}
 ];
 const results=fixtures.map(({id,reference,hypothesis})=>{
  const d=Array.from({length:reference.length+1},()=>Array(hypothesis.length+1).fill(0));
  for(let i=0;i<=reference.length;i++)d[i][0]=i;
  for(let j=0;j<=hypothesis.length;j++)d[0][j]=j;
  for(let i=1;i<=reference.length;i++)for(let j=1;j<=hypothesis.length;j++)d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(reference[i-1]===hypothesis[j-1]?0:1));
  return {id,referenceWords:reference.length,editDistance:d[reference.length][hypothesis.length],wordErrorRate:d[reference.length][hypothesis.length]/reference.length};
 });
 return {schemaVersion:"npi.speech-reference.v1",syntheticOnly:true,modelExecuted:false,audioCaptured:false,externalTransfer:false,productionApproved:false,fixtures:results,corpusWordErrorRate:results.reduce((a,r)=>a+r.editDistance,0)/results.reduce((a,r)=>a+r.referenceWords,0)};
}
export function runGpuReference(){
 const shapes=[[3,5,7],[8,8,8],[5,3,2],[1,1,1]];
 const tile=4;
 const results=shapes.map(([m,n,k])=>{
  const a=Array.from({length:m*k},(_,i)=>(i%7)-3);
  const b=Array.from({length:k*n},(_,i)=>(i%5)-2);
  const plain=Array(m*n).fill(0),tiled=Array(m*n).fill(0);
  for(let i=0;i<m;i++)for(let j=0;j<n;j++)for(let t=0;t<k;t++)plain[i*n+j]+=a[i*k+t]*b[t*n+j];
  for(let ii=0;ii<m;ii+=tile)for(let jj=0;jj<n;jj+=tile)for(let kk=0;kk<k;kk+=tile)for(let i=ii;i<Math.min(ii+tile,m);i++)for(let j=jj;j<Math.min(jj+tile,n);j++)for(let t=kk;t<Math.min(kk+tile,k);t++)tiled[i*n+j]+=a[i*k+t]*b[t*n+j];
  const maximumAbsoluteError=Math.max(...plain.map((v,i)=>Math.abs(v-tiled[i])));
  return {shape:[m,n,k],tile,outputElements:m*n,maximumAbsoluteError};
 });
 return {schemaVersion:"npi.gpu-reference.v1",syntheticOnly:true,cpuOnly:true,gpuExecuted:false,kernelCompiled:false,externalTransfer:false,productionApproved:false,results};
}
