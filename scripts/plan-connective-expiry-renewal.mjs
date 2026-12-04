// Offline expiry-only comparison; no AWS, credentials or mutation path.
import {readFileSync,realpathSync} from "node:fs";
import {resolve,sep} from "node:path";
import {pathToFileURL} from "node:url";
import {prepareOffers} from "./prepare-connective-retail-offers.mjs";
export function planExpiryRenewal(existing,prepared,now){
 const need=(ok,msg)=>{if(!ok)throw Error(msg)};
 const keys=["availableQuantity","brand","category","expiresAt","fulfilmentVerified","grossMinor","gtin","identityConfirmed","image","imageRightsConfirmed","labelInformationVerified","name","netMinor","orderingCapacityOnly","orderingEnabled","pack","priceApproved","productClass","sellerDeliveryCommitment","sku","stockVerified","supplierBackedOrdering","supplyModel","ukRetailApproved","vatBasisPoints","vatTreatmentVerified"];
 const flags=["fulfilmentVerified","identityConfirmed","imageRightsConfirmed","labelInformationVerified","orderingCapacityOnly","orderingEnabled","priceApproved","sellerDeliveryCommitment","supplierBackedOrdering","ukRetailApproved","vatTreatmentVerified"];
 const integer=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
 const read=row=>{
  need(row?.pk?.S==="RETAIL#APPROVED"&&typeof row.sk?.S==="string"&&typeof row.offerJson?.S==="string","Invalid ledger row");
  const p=JSON.parse(row.offerJson.S);
  need(p&&Object.keys(p).sort().join("|")===keys.join("|"),"Unexpected offer fields");
  need(typeof p.gtin==="string"&&/^(?:\d{8}|\d{12}|\d{13}|\d{14})$/.test(p.gtin)&&(10-[...p.gtin.slice(0,-1)].reverse().reduce((s,c,i)=>s+Number(c)*(i%2===0?3:1),0)%10)%10===Number(p.gtin.slice(-1))&&p.sku==="NP-CP-"+p.gtin&&row.sk.S===p.sku,"Invalid offer identity");
  need(p.supplyModel==="supplier_backed"&&p.stockVerified===false&&flags.every(k=>p[k]===true)&&["food_supplement","cosmetic","consumer_non_medicinal"].includes(p.productClass),"Existing supplier-backed eligible offer required");
  need(integer(p.availableQuantity,1,10000)&&integer(p.netMinor,1,99999999)&&[0,500,2000].includes(p.vatBasisPoints)&&integer(p.grossMinor,1,99999999)&&p.grossMinor===p.netMinor+Math.floor((p.netMinor*p.vatBasisPoints+5000)/10000)&&integer(p.expiresAt,1,Number.MAX_SAFE_INTEGER),"Invalid bounded offer values");
  return p;
 };
 need(integer(now,1,Number.MAX_SAFE_INTEGER-31*86400),"Invalid evidence clock");
 need(existing?.coverageComplete===true&&Array.isArray(existing.rows)&&Array.isArray(prepared?.offers)&&Array.isArray(prepared?.blocked)&&prepared.blocked.length===0&&prepared.requested===prepared.offers.length&&prepared.offers.length>0&&prepared.offers.length<=25,"Incomplete or blocked renewal intake; require batches of 1–25");
 const observed=new Map();for(const row of existing.rows){const p=read(row);need(!observed.has(p.sku),"Duplicate ledger record");observed.set(p.sku,p);}
 const seen=new Set(),items=[];
 for(const row of prepared.offers){const p=read(row),old=observed.get(p.sku);need(old&&!seen.has(p.sku),"Missing existing offer or duplicate candidate");seen.add(p.sku);need(old.expiresAt>now,"Expired offer requires separate re-admission review");need(p.expiresAt>old.expiresAt&&p.expiresAt<=now+31*86400,"Renewal expiry not valid");need(keys.filter(k=>k!=="expiresAt").every(k=>Object.is(p[k],old[k])),"Non-expiry field drift; separate review required");items.push({gtin:p.gtin,currentExpiry:old.expiresAt,proposedExpiry:p.expiresAt});}
 return {mode:"offline_read_only",requested:prepared.requested,expiryOnlyCandidates:items.sort((a,b)=>a.gtin.localeCompare(b.gtin)),supplierEvidenceIndependentlyVerified:false,renewalAuthorized:false,writeAuthorized:false,publicationAuthorized:false};
}
function testPlanner(){
 const check=x=>{if(!x)throw Error("assertion failed")};
 const now=1000,g="5021265251858",p={availableQuantity:4,brand:"Fixture",category:"Vitamins",expiresAt:1100,fulfilmentVerified:true,grossMinor:600,gtin:g,identityConfirmed:true,image:"/fixture.webp",imageRightsConfirmed:true,labelInformationVerified:true,name:"Fixture",netMinor:500,orderingCapacityOnly:true,orderingEnabled:true,pack:"30ml",priceApproved:true,productClass:"food_supplement",sellerDeliveryCommitment:true,sku:"NP-CP-"+g,stockVerified:false,supplierBackedOrdering:true,supplyModel:"supplier_backed",ukRetailApproved:true,vatBasisPoints:2000,vatTreatmentVerified:true};
 const row=x=>({pk:{S:"RETAIL#APPROVED"},sk:{S:x.sku},offerJson:{S:JSON.stringify(x)}});
 const fixture=()=>[{coverageComplete:true,rows:[row(p)]},{offers:[row({...p,expiresAt:1200})],blocked:[],requested:1}];
 let a=fixture();const o=planExpiryRenewal(...a,now);check(o.expiryOnlyCandidates.length===1&&!o.writeAuthorized&&!o.renewalAuthorized&&!o.publicationAuthorized&&!o.supplierEvidenceIndependentlyVerified);
 const mutate=(a,key,value)=>{a[1].offers[0]=row({...JSON.parse(a[1].offers[0].offerJson.S),[key]:value})};
 const rejects=[a=>a[0].coverageComplete=false,a=>a[0].rows=[],a=>a[0].rows.push(a[0].rows[0]),a=>a[1].blocked.push({}),a=>a[1].requested=2,a=>mutate(a,"expiresAt",1100),a=>mutate(a,"expiresAt",now+31*86400+1),a=>mutate(a,"availableQuantity",5),a=>mutate(a,"stockVerified",true),a=>mutate(a,"name","Changed"),a=>mutate(a,"privateSupplierCostPence",3),a=>mutate(a,"grossMinor",601),a=>a[0].rows[0]=row({...p,expiresAt:now}),a=>{a[1].offers.push(a[1].offers[0]);a[1].requested=2;}];
 for(const change of rejects){a=fixture();change(a);let denied=false;try{planExpiryRenewal(...a,now)}catch{denied=true}check(denied)}
 return 1+rejects.length;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  if(process.argv.length===3&&process.argv[2]==="--self-test")console.log(testPlanner()+" offline expiry renewal logic cases passed");
  else{
   if(process.argv.length!==5)throw Error("Provide repository root, private existing snapshot and private reviewed intake");
   const root=realpathSync(process.argv[2]);
   const privateFile=p=>{const f=realpathSync(p);if(f===root||f.startsWith(root+sep))throw Error("Private evidence must remain outside repo");return JSON.parse(readFileSync(f,"utf8"));};
   const existing=privateFile(process.argv[3]),intake=privateFile(process.argv[4]);
   const now=Date.now();
   const catalogue=JSON.parse(readFileSync(resolve(root,"src/content/approved-consumer-catalogue.json"),"utf8"));
   const prepared=prepareOffers(intake.records,catalogue,root,now);
   console.log(JSON.stringify(planExpiryRenewal(existing,prepared,Math.floor(now/1000)),null,2));
  }
 }catch{console.error("BLOCKED: renewal evidence incomplete or inconsistent; independent review required");process.exitCode=1;}
}
