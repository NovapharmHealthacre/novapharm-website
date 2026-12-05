// Read-only, offline renewal evidence audit. No network, AWS SDK, credentials or writes.
// Complete coverage and flags are caller assertions, not independent supplier or stock proof.
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
export function auditRenewal(input){
 const require=(ok,msg)=>{if(!ok)throw new Error(msg)};
 const validGtin=v=>typeof v==="string"&&/^(?:\d{8}|\d{12}|\d{13}|\d{14})$/.test(v)&&(10-[...v.slice(0,-1)].reverse().reduce((s,c,i)=>s+Number(c)*(i%2===0?3:1),0)%10)%10===Number(v.slice(-1));
 require(input&&input.coverageComplete===true&&Number.isSafeInteger(input.asOf)&&input.asOf>0&&Number.isSafeInteger(input.horizonSeconds)&&input.horizonSeconds>0&&input.horizonSeconds<=31*86400&&Number.isSafeInteger(input.asOf+input.horizonSeconds),"Complete timestamped evidence required");
 require(Array.isArray(input.offers)&&Array.isArray(input.expectedGtins)&&input.expectedGtins.every(validGtin)&&new Set(input.expectedGtins).size===input.expectedGtins.length,"Invalid expected or observed manifest");
 const seen=new Set(),rows=[];
 for(const o of input.offers){
  require(o&&validGtin(o.gtin)&&o.sku==="NP-CP-"+o.gtin&&!seen.has(o.gtin)&&Number.isSafeInteger(o.expiresAt)&&o.expiresAt>0&&["orderingEnabled","fulfilmentVerified","stockVerified"].every(k=>typeof o[k]==="boolean"),"Invalid or duplicate offer evidence");
  seen.add(o.gtin);
  const status=o.expiresAt<=input.asOf?"expired":o.expiresAt<=input.asOf+input.horizonSeconds?"renewal_due":"outside_horizon";
  rows.push({gtin:o.gtin,expiresAt:o.expiresAt,status,orderingFlag:o.orderingEnabled,fulfilmentFlag:o.fulfilmentVerified,stockFlag:o.stockVerified});
 }
 const expected=new Set(input.expectedGtins);
 return {mode:"offline_read_only",asOf:input.asOf,horizonSeconds:input.horizonSeconds,observed:rows.length,orderingFlags:rows.filter(x=>x.orderingFlag).length,fulfilmentFlags:rows.filter(x=>x.fulfilmentFlag).length,stockFlags:rows.filter(x=>x.stockFlag).length,expired:rows.filter(x=>x.status==="expired").length,renewalDue:rows.filter(x=>x.status==="renewal_due").length,missingExpected:input.expectedGtins.filter(x=>!seen.has(x)).sort(),unexpectedObserved:rows.filter(x=>!expected.has(x.gtin)).map(x=>x.gtin).sort(),rows:rows.sort((a,b)=>a.gtin.localeCompare(b.gtin)),physicalStockCertified:false,renewalAuthorized:false,publicationAuthorized:false,writeAuthorized:false};
}
function runTests(){
 const check=(ok)=>{if(!ok)throw new Error("test assertion failed")};
 const g="5021265251858",g2="4006381333931",g3="5901234123457";
 const fixture=()=>({coverageComplete:true,asOf:1000,horizonSeconds:100,expectedGtins:[g,g2],offers:[{sku:"NP-CP-"+g2,gtin:g2,expiresAt:1100,orderingEnabled:true,fulfilmentVerified:true,stockVerified:false}]});
 const out=auditRenewal(fixture());check(out.renewalDue===1&&out.missingExpected[0]===g&&out.stockFlags===0&&!out.renewalAuthorized&&!out.publicationAuthorized&&!out.writeAuthorized&&!out.physicalStockCertified);
 let x=fixture();x.offers[0].expiresAt=1000;check(auditRenewal(x).expired===1);
 x=fixture();x.offers[0].expiresAt=1101;check(auditRenewal(x).renewalDue===0);
 x=fixture();x.offers[0].gtin=g3;x.offers[0].sku="NP-CP-"+g3;check(auditRenewal(x).unexpectedObserved[0]===g3);
 x=fixture();x.offers[0].stockVerified=true;check(auditRenewal(x).stockFlags===1&&!auditRenewal(x).physicalStockCertified);
 const rejects=[x=>x.coverageComplete=false,x=>x.offers.push(x.offers[0]),x=>x.offers[0].sku="WRONG",x=>x.offers[0].expiresAt=NaN,x=>x.offers[0].fulfilmentVerified="true",x=>x.expectedGtins.push(x.expectedGtins[0]),x=>x.expectedGtins.push("5021265251859"),x=>x.horizonSeconds=0,x=>x.asOf=Number.MAX_SAFE_INTEGER,x=>x.offers[0].expiresAt=0];
 for(const alter of rejects){x=fixture();alter(x);let denied=false;try{auditRenewal(x)}catch{denied=true}check(denied)}
 return 5+rejects.length;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    if(process.argv.length===3&&process.argv[2]==="--self-test")console.log(runTests()+" offline renewal audit cases passed");
    else if(process.argv.length===3)console.log(JSON.stringify(auditRenewal(JSON.parse(readFileSync(process.argv[2],"utf8"))),null,2));
    else throw new Error("Provide a normalized private evidence JSON file or --self-test");
  }catch{console.error("BLOCKED: incomplete or inconsistent renewal evidence; manual review required");process.exitCode=1;}
}
