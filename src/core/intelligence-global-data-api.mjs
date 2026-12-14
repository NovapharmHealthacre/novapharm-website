import register from "../../docs/intelligence/global-data-masterplan-20261202.json" with {type:"json"};
import manifest from "../../docs/intelligence/global-api-masterplan-20261202.json" with {type:"json"};
import atlas from "../../apps/portal/data/atlas-v3-catalog.json" with {type:"json"};
import {globalResearchDirectory,globalResearchRequirements,globalResearchSummary} from "./intelligence-global-data-masterplan.mjs";

/** Server-side candidate. Not mounted on a production route. The injected board
 * authorizer must independently validate the actual authenticated request.
 * Returns planning metadata only; never grants rights, ingests, or invokes AI.
 */
const prefix=manifest.basePath;
const headers=Object.freeze({"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"});
const respond=(status,body)=>({status,headers,body});
const deny=(status,error)=>respond(status,{error,productionAccepted:false});
const metadata=body=>respond(200,{...body,classification:"research-candidate-metadata",productionAccepted:false,liveObservationsAvailable:false});
function parameters(url,allowed){
 if([...url.searchParams.keys()].some(k=>!allowed.includes(k)))throw new Error("invalid query");
 for(const key of allowed)if(url.searchParams.getAll(key).length>1)throw new Error("duplicate query");
}
function int(value,fallback,min,max){
 if(value===null)return fallback;
 if(!/^[0-9]{1,4}$/.test(value))throw new Error("invalid number");
 const n=Number(value);if(n<min||n>max)throw new Error("invalid number");return n;
}
function marketProjection(m){
 return {iso2:m.iso2,iso3:m.iso3,name:m.name,region:m.region,nationalSourceCount:m.nationalSourceIds.length,discovery:m.discovery,productionAccepted:false};
}
export function createGlobalResearchMetadataGateway({authorizeBoardRequest}={}){
 if(typeof authorizeBoardRequest!=="function")throw new TypeError("Independent board authentication required");
 return async request=>{
  let authorized=false;
  try{authorized=(await authorizeBoardRequest(request))===true;}catch{}
  if(!authorized)return deny(403,"Authorised board session required");
  let url;
  try{if(typeof request?.url!=="string"||request.url.length>2048)throw new Error();url=new URL(request.url,"https://internal.invalid");}
  catch{return deny(400,"Invalid request");}
  if(!url.pathname.startsWith(prefix+"/"))return deny(404,"Unknown route");
  const path=url.pathname.slice(prefix.length);
  try{
   if(request.method==="GET"&&path==="/geography/countries"){
    parameters(url,["q","page","limit"]);const q=url.searchParams.get("q")??"";
    const page=int(url.searchParams.get("page"),1,1,250),limit=int(url.searchParams.get("limit"),25,1,50);
    const all=globalResearchDirectory(q);return metadata({summary:globalResearchSummary(),page,limit,total:all.length,markets:all.slice((page-1)*limit,page*limit).map(marketProjection)});
   }
   const geography=path.match(/^\/geography\/([A-Z]{2})\/(overview|coverage)$/);
   if(request.method==="GET"&&geography){
    parameters(url,[]);const m=register.markets.find(x=>x.iso2===geography[1]);
    if(!m)return deny(404,"Unknown market");
    const requirements=globalResearchRequirements(m.iso2);
    if(geography[2]==="overview")return metadata({market:marketProjection(m),domains:requirements.length,observations:null,reason:"Accepted source observations required"});
    return metadata({market:marketProjection(m),requirements,freshness:null,reason:"Planning coverage only; source rights and ingestion unverified"});
   }
   if(request.method==="GET"&&path==="/atlas/layers"){
    parameters(url,[]);return metadata({layers:atlas.layers.map(x=>({name:x.name,kind:x.kind,observations:null}))});
   }
   const blocked=manifest.routes.find(x=>x.method===request.method&&(x.path===path||(x.path.includes("{iso2}")&&new RegExp("^"+x.path.replace("{iso2}","[A-Z]{2}")+"$").test(path))));
   if(blocked)return deny(503,"Source or operational acceptance required");
   return deny(404,"Unknown route");
  }catch{return deny(400,"Invalid research query");}
 };
}
