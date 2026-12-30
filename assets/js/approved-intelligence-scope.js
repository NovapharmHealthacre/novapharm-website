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
  const chart=lab.querySelector("[data-lab-chart]"),table=lab.querySelector("[data-lab-table]");
  const ctx=chart?.getContext("2d");
  const resetChart=()=>{if(ctx){ctx.clearRect(0,0,640,280);ctx.fillStyle="#fff";ctx.fillRect(0,0,640,280);chart.dataset.seriesCount="0";}};
  const clear=()=>{resetChart();if(table)table.replaceChildren();};
  const invalid=()=>{clear();show("Invalid inputs","—","Enter finite values within the stated limits.");};
  const rect=(x,y,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h);};
  const line=(points,color,width=1,dash=[])=>{ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.strokeStyle=color;ctx.lineWidth=width;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([]);};
  const txt=(x,y,label,anchor="left")=>{ctx.font="17px system-ui, sans-serif";ctx.fillStyle="#344559";ctx.textAlign=anchor;ctx.fillText(label,x,y);};
  function plot({series,min,max,xmax,ylabel,xlabel,marks=[],band=[],interval}){
   if(!ctx)return;resetChart();
   const x=n=>55+n/xmax*550,y=n=>225-(n-min)/Math.max(max-min,1)*175;
   txt(14,20,ylabel);
   for(let i=0;i<=4;i++){const v=min+(max-min)*i/4;line([[55,y(v)],[605,y(v)]],"#e3e7ed");txt(48,y(v)+4,fmt(v),"right");}
   for(const n of band)rect(x(n)-1.4,50,2.8,175,"#e3ecff");
   series.forEach(({points,color,dash})=>line(points.map(([a,b])=>[x(a),y(b)]),color,2.5,dash?[5,4]:[]));
   if(interval){
    const [a,lo,hi]=interval;
    line([[x(a),y(lo)],[x(a),y(hi)]],"#9d1b32",3);
    for(const bound of [lo,hi])line([[x(a)-7,y(bound)],[x(a)+7,y(bound)]],"#9d1b32",2);
    txt(605,20,"Forecast range","right");
   }
   marks.forEach(([a,b])=>{ctx.beginPath();ctx.arc(x(a),y(b),5,0,Math.PI*2);ctx.fillStyle="#9d1b32";ctx.fill();});
   txt(55,245,"0");txt(605,245,String(xmax),"right");txt(330,267,xlabel,"center");chart.dataset.seriesCount=String(series.length);
  }
  function renderRecords(run){
   if(!table)return;table.replaceChildren();const t=document.createElement("table"),head=document.createElement("thead"),hr=document.createElement("tr"),body=document.createElement("tbody");
   for(const v of ["Source ID","Medicine label","Quantity","Unit","Disposition"]){const th=document.createElement("th");th.scope="col";th.textContent=v;hr.append(th);}head.append(hr);t.append(head);
   const seen=new Set();
   for(const r of records){const [id,name,q,u]=r,key=JSON.stringify(r);let status="Pending review";if(run)status=seen.has(key)?"Duplicate excluded":u!=="packs"||name.trim()!=="Example compound A"||(q!==null&&(!Number.isFinite(q)||q<0))?"Quarantined":q===null?"Missing · unknown":q===0?"Accepted fixture · zero":"Accepted fixture";seen.add(key);const row=document.createElement("tr");for(const value of [id,run?name.trim():name,q===null?"—":q,u,status]){const td=document.createElement("td");td.textContent=String(value);row.append(td);}body.append(row);}
   t.append(body);table.append(t);
  }
  const kind=lab.dataset.lab;
  function update(){
   if(kind==="allocation"){
    const b=num("budget"),d=num("demand"),m=num("minimum");
    if(!bounded(b,0,100000)||!bounded(d,0,200)||!bounded(m,0,120)||!Number.isInteger(d)||!Number.isInteger(m))return invalid();
    let best=null;for(let a=0;a<=80;a++){const z=d-a,c=6*a+9*z;if(z>=m&&z<=120&&c<=b&&(!best||c<best.c))best={a,z,c};}
    if(ctx){resetChart();if(best){const a=d?best.a/d*550:0,z=d?best.z/d*550:0;rect(45,90,a,52,"#2546d8");rect(45+a,90,z,52,"#9d1b32");txt(45,70,"Allocation · "+d+" packs");txt(45,177,"Source A: "+best.a+" packs");txt(45,207,"Source B: "+best.z+" packs");chart.dataset.seriesCount="2";}}
    return best?show("Feasible · minimum cost",money(best.c),"Source A: "+best.a+" packs · Source B: "+best.z+" packs · Remaining budget: "+money(b-best.c)):show("Infeasible","—","No allocation meets all requirements.");
   }
   if(kind==="interval"){
    const c=field("confidence").value,z=c==="80"?1.28:1.96,errors=history.slice(1).map((v,i)=>v-history[i]),sd=Math.sqrt(errors.reduce((s,e)=>s+e*e,0)/errors.length),last=history.at(-1),mae=errors.reduce((s,e)=>s+Math.abs(e),0)/errors.length;
    plot({series:[{points:history.map((v,i)=>[i,v]),color:"#2546d8"},{points:[[11,last],[12,last]],color:"#9d1b32",dash:true}],min:Math.min(40,last-z*sd),max:Math.max(120,last+z*sd),xmax:12,ylabel:"Packs per period · synthetic history",xlabel:"Period · next at 12",marks:[[12,last]],interval:[12,last-z*sd,last+z*sd]});
    if(chart) chart.setAttribute("aria-label", "Simulated pack demand by period: "+history.join(", ")+". Forecast "+last+" packs. Approximate "+c+"% prediction interval: "+fmt(last-z*sd)+" to "+fmt(last+z*sd)+" packs.");
    return show("Approximate "+c+"% interval",last+" packs",fmt(last-z*sd)+"–"+fmt(last+z*sd)+" packs · Historical MAE "+fmt(mae));
   }
   if(kind==="evidence"){
    const record={observed:["Observed · synthetic","0 packs","Direct observation · Example warehouse count. Known zero; include in numeric aggregates."],missing:["Not observed","—","No count supplied. Unknown; exclude from numeric aggregates and flag coverage."],estimated:["Estimated · synthetic","85 packs","Example model output, not independently evaluated. Keep separate from observations."]}[field("record").value];
    if(record)show(...record);return;
   }
   if(kind==="inventory"){
    const [m,c,p,h,b,s]=["multiplier","purchase","shortage","holding","budget","service"].map(num);
    if(![[m,70,150],[c,1,50],[p,0,100],[h,0,30],[b,0,20000],[s,50,100]].every(v=>bounded(...v)))return invalid();
    const d=[70,100,140].map(v=>Math.round(v*m/100)),pr=[.25,.5,.25],mean=d.reduce((a,v,i)=>a+v*pr[i],0);let best=null;const curve=[],feasible=[];
    for(let q=0;q<=200;q++){let cost=c*q,filled=0;d.forEach((v,i)=>{cost+=pr[i]*(p*Math.max(v-q,0)+h*Math.max(q-v,0));filled+=pr[i]*Math.min(v,q);});const rate=filled/mean,ok=c*q<=b&&rate+1e-12>=s/100;curve.push([q,cost]);if(ok){feasible.push(q);if(!best||cost<best.cost)best={q,cost,rate};}}
    plot({series:[{points:curve,color:"#2546d8"}],min:0,max:Math.max(...curve.map(p=>p[1]),1)*1.05,xmax:200,ylabel:"Expected total cost (£)",xlabel:"Order packs · shading = feasible",marks:best?[[best.q,best.cost]]:[],band:feasible});
    return best?show("Optimal synthetic order",best.q+" packs","Expected cost "+money(best.cost)+" · Expected fill "+fmt(100*best.rate)+"% · Demand states "+d.join(" / ")):show("No solution","—","No integer order satisfies budget and expected fill constraints.");
   }
   if(kind==="models"){
    const method=field("method").value,alpha=num("alpha")/100;field("alpha").disabled=method!=="ses";if(!bounded(alpha,.1,.9))return invalid();
    const predictions=[];for(let t=8;t<=held.length;t++){const prev=held.slice(0,t);let v=prev.at(-1);if(method==="avg")v=prev.slice(-3).reduce((a,x)=>a+x,0)/3;if(method==="ses"){v=prev[0];prev.slice(1).forEach(x=>{v=alpha*x+(1-alpha)*v;});}predictions.push(v);}
    const err=predictions.slice(0,-1).map((v,i)=>held[i+8]-v),mae=err.reduce((a,e)=>a+Math.abs(e),0)/err.length,rmse=Math.sqrt(err.reduce((a,e)=>a+e*e,0)/err.length);
    plot({series:[{points:held.map((v,i)=>[i,v]),color:"#2546d8"},{points:predictions.map((v,i)=>[i+8,v]),color:"#9d1b32",dash:true}],min:40,max:150,xmax:18,ylabel:"Packs per period · blue observed, red forecast",xlabel:"Period · held-out prediction begins at 8",marks:[[18,predictions.at(-1)]]});
    return show("Held-out MAE",fmt(mae)+" packs","RMSE "+fmt(rmse)+" packs · Next prediction "+fmt(predictions.at(-1))+" packs");
   }
   if(kind==="quality"){
    const seen=new Set();let count=0,dup=0,quarantine=0,missing=0,total=0;
    for(const r of records){const key=JSON.stringify(r),[,name,q,u]=r;if(seen.has(key))dup++;else if(u!=="packs"||name.trim()!=="Example compound A"||(q!==null&&(!Number.isFinite(q)||q<0)))quarantine++;else if(q===null)missing++;else{count++;total+=q;}seen.add(key);}
    renderRecords(true);
    return show("Accepted numeric records: "+count,total+" packs",dup+" duplicate · "+quarantine+" quarantined · "+missing+" missing · Explicit zero preserved");
   }
  }
  lab.querySelectorAll("input,select").forEach(el=>{el.addEventListener("input",update);el.addEventListener("change",update);});
  lab.querySelector("[data-run]")?.addEventListener("click",update);
  lab.querySelector("[data-reset]")?.addEventListener("click",()=>{if(kind==="quality"){renderRecords(false);show("Raw records: 8","—","Validation not run.");}else{for(const el of lab.querySelectorAll("input"))el.value=el.defaultValue;update();}});
  if(kind!=="quality")update();else renderRecords(false);
 }
}
