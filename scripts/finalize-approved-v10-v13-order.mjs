import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
function order(html,kind){
 const find=(rx,name)=>{const m=[...html.matchAll(rx)];if(m.length!==1)throw Error("Expected one "+name+"; found "+m.length);return m[0][0];};
 const section=(test,name)=>{const m=[...html.matchAll(/<section\b[^>]*>[\s\S]*?<\/section>/gi)].filter(x=>test(x[0]));if(m.length!==1)throw Error("Expected one "+name+" section; found "+m.length);return m[0][0];};
 const move=(block,anchor)=>{if(!html.includes(block)||!html.includes(anchor)||block===anchor)throw Error("Invalid relocation");html=html.replace(block,"");html=html.replace(anchor,block+anchor);};
 const title=(id,text)=>{const rx=new RegExp('(<h2\\b[^>]*\\bid="'+id+'"[^>]*>)[\\s\\S]*?(</h2>)','g');if([...html.matchAll(rx)].length!==1)throw Error("Missing heading "+id);html=html.replace(rx,(_,a,b)=>a+text+b);};
 const scopeRx=/<!-- npx-approved-integration-start -->[\s\S]*?<!-- npx-approved-integration-end -->/g;
 if(kind==="home"){
  for(const [id,text] of [["oncology-title","Behind every medicine, a life."],["products-title","Health, in everyday life."],["contact-title","Science. Access. Human possibility."]])if(html.includes('id="'+id+'"'))title(id,text);
  const scope=find(scopeRx,"canonical scope");
  const purpose=scope.match(/<div class="npx-purpose" data-npx-purpose>[\s\S]*?<\/div><\/div>/);
  const assurance=scope.match(/<div class="npx-assurance" data-npx-assurance>[\s\S]*?<\/div>/);
  if(purpose||assurance){
   if(!purpose||!assurance)throw Error("Incomplete purpose/assurance pair");
   html=html.replace(scope,scope.replace(purpose[0],"").replace(assurance[0],""));
   const hero=section(s=>/<h1\b[^>]*>Medicine\. Beyond borders\.<\/h1>/.test(s),"hero");
   const closing=section(s=>/<h2\b[^>]*>Science\. Access\. Human possibility\.<\/h2>/.test(s),"closing");
   html=html.replace(hero,hero+'<!-- npx-ordered-purpose-start --><section class="npx-estate"><div class="npx-inner">'+purpose[0]+'</div></section><!-- npx-ordered-purpose-end -->');
   html=html.replace(closing,'<!-- npx-ordered-assurance-start --><section class="npx-estate"><div class="npx-inner">'+assurance[0]+'</div></section><!-- npx-ordered-assurance-end -->'+closing);
  }
  const marker="<!-- npx-approved-editorial-chapters-start -->";
  const oncology=section(s=>/<h2\b[^>]*>Behind every medicine, a life\.<\/h2>/.test(s),"oncology");
  const sourcing=section(s=>/<h2\b[^>]*>The world\.(?:<br>|\s+)Within reach\.<\/h2>/.test(s),"sourcing");
  const workspace=find(scopeRx,"canonical scope");
  move(oncology,marker);move(sourcing,marker);move(workspace,marker);
 }else{
  const purpose=section(s=>/\bid="npi-purpose-title"/.test(s),"Intelligence purpose");
  const research=section(s=>/\bid="intelligence-research"/.test(s.slice(0,s.indexOf(">")+1)),"research");
  move(purpose,research);
  const scope=find(scopeRx,"canonical scope");
  html=html.replace(scope,scope.replace("<h2>One medicine. Many perspectives.</h2>","<h2>Four perspectives. One connected intelligence.</h2>").replace('<h3 class="npx-ecosystem-title">Four perspectives. One connected intelligence.</h3>',"").replace("<h2>Every conclusion should be accountable.</h2>","<h3>Evidence before authority.</h3>"));
 }
 return html;
}
const norm=s=>s.replace(/<[^>]+>/g," ").replace(/&(?:amp|#39|apos|nbsp);/g,x=>({"&amp;":"&","&#39;":"'","&apos;":"'","&nbsp;":" "}[x])).replace(/\s+/g," ").trim();
function parity(html,ref){const heads=[...html.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/gi)].map(x=>norm(x[1])).filter(x=>ref.headings.includes(x));if(JSON.stringify(heads)!==JSON.stringify(ref.headings))throw Error("Heading mismatch "+ref.id+" "+JSON.stringify(heads));const h1=[...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/gi)].map(x=>norm(x[1]));if(h1.length!==1||h1[0]!==ref.h1)throw Error("H1 mismatch");}
const manifest=JSON.parse(readFileSync("src/content/approved-v10-v13.json","utf8"));
for(const [path,kind,i] of [["index.html","home",0],["technology/index.html","legacy",1]]){
 const out=order(readFileSync(path,"utf8"),kind);
 parity(out,manifest.references[i]);
 assert.equal(order(out,kind),out,"Non-idempotent editorial ordering");
 writeFileSync(path,out,"utf8");
}
console.log("Canonical V10/V13 heading order passed; visual and runtime acceptance remain separate.");
