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

/* Bounded synthetic allocation; no service, persistence or commercial execution. */
function npxAllocate(budget,demand,minB){
  if(![budget,demand,minB].every(Number.isSafeInteger)||budget<0||budget>100000||demand<0||demand>200||minB<0||minB>120)return "Invalid assumptions. Enter whole numbers within the stated bounds.";
  let best=null;
  for(let b=minB;b<=Math.min(120,demand);b++){
    const a=demand-b,cost=6*a+9*b;
    if(a<0||a>80||cost>budget)continue;
    if(!best||cost<best.cost)best={a,b,cost};
  }
  return best?"Feasible minimum: £"+best.cost+" · Source A: "+best.a+" packs · Source B: "+best.b+" packs.":"No feasible allocation within these assumptions.";
}
for(const lab of document.querySelectorAll("[data-npx-supply-lab]")){
  const b=lab.querySelector("[data-npx-budget]"),d=lab.querySelector("[data-npx-demand]"),m=lab.querySelector("[data-npx-minb]"),out=lab.querySelector("[data-npx-supply-result]");
  if(!b||!d||!m||!out)continue;
  const run=()=>{out.textContent=npxAllocate(b.valueAsNumber,d.valueAsNumber,m.valueAsNumber)};
  lab.querySelector("[data-npx-solve]")?.addEventListener("click",run);run();
}
const npxEngines=[
 ["Intelligence that investigates.","Our scientific reasoning research direction brings formal mathematics, scientific computation, evidence retrieval and model evaluation into a common workflow.","Research discipline","Run reasoning example",["Mathematical proof","Scientific hypothesis","Economic model"],["","Define a measurable outcome, isolate confounders and pre-register a comparison. A proposed hypothesis is not an established fact.","With outcomes £80, £100 and £140 and weights ¼, ½ and ¼, the expected value is £105. Explicit assumptions precede interpretation."]],
 ["A medicine, in every dimension.","A professional research workspace for canonical identity, evidence, markets, supply, regulation and strategic intelligence. Protected access remains required.","Research lens","Open selected research lens",["Medicine identity","Market access","Clinical evidence"],["Resolve substance, formulation, strength, pack and jurisdiction. An unresolved match remains unresolved.","Separate price type, currency, time period, reimbursement and access evidence.","Identify study type, population, endpoints and limitations; do not infer treatment guidance."]],
 ["Better decisions begin with alternatives.","Decision intelligence connects uncertain demand, cost, constraints and evidence; it makes a trade-off inspectable rather than automatically acting on it.","Scenario objective","Evaluate alternatives",["Minimise expected cost","Maximise availability","Balance cost and risk"],["Minimise expected purchase, shortage and holding costs subject to the budget and service floor.","Increase the service floor; compare additional cost and whether the budget remains feasible.","Increase the shortage penalty to examine sensitivity to unmet demand."]],
 ["Turn a question into an investigation.","A research planning direction for defining a hypothesis, finding permitted sources, selecting computational methods and recording independent verification.","Investigation mode","Generate research plan",["Mathematical conjecture","Economic forecasting","Scientific literature"],["1. State axioms and conjecture. 2. Reproduce known lemmas. 3. Search counterexamples. 4. Formalise proof and request independent review.","1. Define target and horizon. 2. Audit historical data. 3. Separate time-ordered holdout. 4. Compare errors and publish limitations.","1. Define research question. 2. Specify search and inclusion criteria. 3. Extract evidence with provenance. 4. Review quality and uncertainty."]]
];
function npxPerspectiveOutput(engine,choice,b){
 const model=npxEngines[engine];
 if(!model||!Number.isInteger(choice)||choice<0||choice>=model[4].length)return "Select a supported local reference.";
 if(engine===0&&choice===0){
  if(!Number.isSafeInteger(b)||b<0||b>12)return "Enter a whole-number coefficient from 0 to 12.";
  return "Global minimum: "+(13-b*b/4).toFixed(2)+" at x="+(b/2).toFixed(2)+". Since f″=2>0, this is the unique global minimum.";
 }
 return model[5][choice];
}
for(const lab of document.querySelectorAll("[data-npx-perspectives]")){
 const q=s=>lab.querySelector(s),buttons=[...lab.querySelectorAll("[data-npx-engine]")],choice=q("[data-npx-engine-choice]"),coefficient=q("[data-npx-coefficient]"),label=q("[data-npx-coefficient-label]"),out=q("[data-npx-engine-output]");
 if(!choice||!coefficient||!label||!out||buttons.length!==4)continue;
 let engine=0;
 const run=()=>{const c=Number(choice.value);label.hidden=engine!==0||c!==0;out.textContent=npxPerspectiveOutput(engine,c,coefficient.valueAsNumber)};
 const select=i=>{engine=i;const m=npxEngines[i];buttons.forEach((b,n)=>b.setAttribute("aria-pressed",String(n===i)));q("[data-npx-engine-title]").textContent=m[0];q("[data-npx-engine-desc]").textContent=m[1];q("[data-npx-choice-label]").textContent=m[2];q("[data-npx-engine-run]").textContent=m[3];choice.replaceChildren(...m[4].map((v,n)=>{const opt=document.createElement("option");opt.value=String(n);opt.textContent=v;return opt}));choice.value="0";run()};
 buttons.forEach((b,i)=>b.addEventListener("click",()=>select(i)));choice.addEventListener("change",run);coefficient.addEventListener("input",run);q("[data-npx-engine-run]").addEventListener("click",run);select(0);
}
