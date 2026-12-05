/* Public catalogue filtering only: no network, protected data or persistence. */
for (const root of document.querySelectorAll("[data-npx-scope]")) {
  const input = root.querySelector("[data-npx-filter]");
  const availability = root.querySelector("[data-npx-availability]");
  const group = root.querySelector("[data-npx-group-filter]");
  const reset = root.querySelector("[data-npx-reset]");
  const status = root.querySelector("[data-npx-result]");
  const empty = root.querySelector("[data-npx-empty]");
  const rows = [...root.querySelectorAll("[data-npx-record]")];
  if (!input || !availability || !group || !reset || !status || !empty) continue;
  const filter = () => {
    const terms = input.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let count = 0;
    for (const row of rows) {
      const match = terms.every(term => row.textContent.toLowerCase().includes(term)) &&
        (!availability.value || row.dataset.npxState === availability.value) &&
        (!group.value || row.dataset.npxGroup === group.value);
      row.hidden = !match;
      if (match) count++;
    }
    status.textContent = count + " of " + rows.length + " workspaces";
    empty.hidden = count !== 0;
  };
  input.addEventListener("input", filter);
  availability.addEventListener("change", filter);
  group.addEventListener("change", filter);
  reset.addEventListener("click", () => {
    input.value = availability.value = group.value = "";
    filter();
    input.focus();
  });
  filter();
}

/* V10/V13 PANDORA: original synthetic fixtures; no network, storage or authority. */
{
 const money=n=>new Intl.NumberFormat("en-GB",{style:"currency",currency:"GBP",minimumFractionDigits:0,maximumFractionDigits:2}).format(n);
 const fmt=n=>n.toFixed(1), bounded=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max;
 const history=[62,68,65,78,72,84,80,87,83,91,85,94],held=[62,70,67,82,75,86,83,94,89,106,91,112,102,119,105,128,114,133];
 const records=[["S-01"," Example compound A ",120,"packs"],["S-01"," Example compound A ",120,"packs"],["S-02","Example compound A",0,"packs"],["S-03","Example compound A",null,"packs"],["S-04","Example compound A",80,"unknown"],["S-05","Compound ?",30,"packs"],["S-06","Example compound A",-4,"packs"],["S-07","Example compound A",35,"packs"]];
 for(const lab of document.querySelectorAll(".npx-labs [data-lab]")){
  const field=k=>lab.querySelector('[data-field="'+k+'"]'),num=k=>field(k).valueAsNumber;
  const show=(state,value,detail)=>{for(const [k,v] of Object.entries({state,value,detail}))lab.querySelector("[data-"+k+"]").textContent=v;};
  const invalid=()=>show("Invalid inputs","—","Enter finite values within the stated limits.");
  const kind=lab.dataset.lab;
  function update(){
   if(kind==="allocation"){
    const b=num("budget"),d=num("demand"),m=num("minimum");
    if(!bounded(b,0,100000)||!bounded(d,0,200)||!bounded(m,0,120)||!Number.isInteger(d)||!Number.isInteger(m))return invalid();
    let best=null;for(let a=0;a<=80;a++){const z=d-a,c=6*a+9*z;if(z>=m&&z<=120&&c<=b&&(!best||c<best.c))best={a,z,c};}
    return best?show("Feasible · minimum cost",money(best.c),"Source A: "+best.a+" packs · Source B: "+best.z+" packs · Remaining budget: "+money(b-best.c)):show("Infeasible","—","No allocation meets all requirements.");
   }
   if(kind==="interval"){
    const c=field("confidence").value,z=c==="80"?1.28:1.96,errors=history.slice(1).map((v,i)=>v-history[i]),sd=Math.sqrt(errors.reduce((s,e)=>s+e*e,0)/errors.length),last=history.at(-1),mae=errors.reduce((s,e)=>s+Math.abs(e),0)/errors.length;
    return show("Approximate "+c+"% interval",last+" packs",fmt(last-z*sd)+"–"+fmt(last+z*sd)+" packs · Historical MAE "+fmt(mae));
   }
   if(kind==="evidence"){
    const record={observed:["Observed · synthetic","0 packs","Direct observation · Example warehouse count. Known zero; include in numeric aggregates."],missing:["Not observed","—","No count supplied. Unknown; exclude from numeric aggregates and flag coverage."],estimated:["Estimated · synthetic","85 packs","Example model output, not independently evaluated. Keep separate from observations."]}[field("record").value];
    if(record)show(...record);return;
   }
   if(kind==="inventory"){
    const [m,c,p,h,b,s]=["multiplier","purchase","shortage","holding","budget","service"].map(num);
    if(![[m,70,150],[c,1,50],[p,0,100],[h,0,30],[b,0,20000],[s,50,100]].every(v=>bounded(...v)))return invalid();
    const d=[70,100,140].map(v=>Math.round(v*m/100)),pr=[.25,.5,.25],mean=d.reduce((a,v,i)=>a+v*pr[i],0);let best=null;
    for(let q=0;q<=200;q++){let cost=c*q,filled=0;d.forEach((v,i)=>{cost+=pr[i]*(p*Math.max(v-q,0)+h*Math.max(q-v,0));filled+=pr[i]*Math.min(v,q);});const rate=filled/mean;if(c*q<=b&&rate+1e-12>=s/100&&(!best||cost<best.cost))best={q,cost,rate};}
    return best?show("Optimal synthetic order",best.q+" packs","Expected cost "+money(best.cost)+" · Expected fill "+fmt(100*best.rate)+"% · Demand states "+d.join(" / ")):show("No solution","—","No integer order satisfies budget and expected fill constraints.");
   }
   if(kind==="models"){
    const method=field("method").value,alpha=num("alpha")/100;field("alpha").disabled=method!=="ses";if(!bounded(alpha,.1,.9))return invalid();
    const predictions=[];for(let t=8;t<=held.length;t++){const prev=held.slice(0,t);let v=prev.at(-1);if(method==="avg")v=prev.slice(-3).reduce((a,x)=>a+x,0)/3;if(method==="ses"){v=prev[0];prev.slice(1).forEach(x=>{v=alpha*x+(1-alpha)*v;});}predictions.push(v);}
    const err=predictions.slice(0,-1).map((v,i)=>held[i+8]-v),mae=err.reduce((a,e)=>a+Math.abs(e),0)/err.length,rmse=Math.sqrt(err.reduce((a,e)=>a+e*e,0)/err.length);
    return show("Held-out MAE",fmt(mae)+" packs","RMSE "+fmt(rmse)+" packs · Next prediction "+fmt(predictions.at(-1))+" packs");
   }
   if(kind==="quality"){
    const seen=new Set();let count=0,dup=0,quarantine=0,missing=0,total=0;
    for(const r of records){const key=JSON.stringify(r),[,name,q,u]=r;if(seen.has(key))dup++;else if(u!=="packs"||name.trim()!=="Example compound A"||(q!==null&&(!Number.isFinite(q)||q<0)))quarantine++;else if(q===null)missing++;else{count++;total+=q;}seen.add(key);}
    return show("Accepted numeric records: "+count,total+" packs",dup+" duplicate · "+quarantine+" quarantined · "+missing+" missing · Explicit zero preserved");
   }
  }
  lab.querySelectorAll("input,select").forEach(el=>{el.addEventListener("input",update);el.addEventListener("change",update);});
  lab.querySelector("[data-run]")?.addEventListener("click",update);
  lab.querySelector("[data-reset]")?.addEventListener("click",()=>{if(kind==="quality")show("Raw records: 8","—","Validation not run.");else{for(const el of lab.querySelectorAll("input"))el.value=el.defaultValue;update();}});
  if(kind!=="quality")update();
 }
}
