import {createHash} from "node:crypto";
import {compareHistoryInventories} from "./uk-historical-source-inventory.mjs";

// A private metadata-review queue, never an ingestion authorization or a publication ledger.
const schema="novapharm.uk.history-review-checkpoint.v1";
const sha=/^[a-f0-9]{64}$/;
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const actions=new Set(["new-resource-review","changed-resource-review","missing-resource-review"]);
const classifications=new Set(["dated-candidate","quality-hold","unclassified","publisher-deleted","state-unresolved","possible-withdrawal"]);
const maxPending=20000;
const deny=m=>{throw Error("UK review checkpoint refused: "+m);};
const dateOK=x=>typeof x==="string"&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const eventId=e=>createHash("sha256").update(JSON.stringify([e.sourceId,e.observedAt,e.publisherMetadataSha256,e.resourceId,e.period,e.action,e.classification])).digest("hex");
function validatePending(e,sourceId,latestTime){
 if(!e||e.sourceId!==sourceId||!uuid.test(e.resourceId??"")||!dateOK(e.observedAt)||Date.parse(e.observedAt)>Date.parse(latestTime)||!sha.test(e.publisherMetadataSha256??"")||!actions.has(e.action)||!classifications.has(e.classification)||!(e.period===null||typeof e.period==="string"&&/^(?:19|20)\d{2}(?:(?:-(?:0[1-9]|1[0-2]|Q[1-4]))|(?:\/\d{2}-Q[1-4]))$/.test(e.period))||e.eventId!==eventId(e)||e.status!=="pending-independent-review"||e.canIngest!==false||e.canPublish!==false)deny("invalid pending event");
}
export function advanceHistoryReviewCheckpoint(previous,current){
 // Existing inventory validation and forward time enforcement apply even on first scan.
 const diff=compareHistoryInventories(previous===null?null:previous?.snapshot,current);
 const sourceId=current.sourceId;
 const retained=previous===null?[]:previous.pending;
 if(previous!==null&&(previous.schema!==schema||previous.sourceId!==sourceId||previous.canIngest!==false||previous.canPublish!==false||!Array.isArray(retained)||retained.length>maxPending))deny("invalid prior checkpoint");
 const seen=new Set();
 for(const e of retained){validatePending(e,sourceId,previous.snapshot.checkedAt);if(seen.has(e.eventId))deny("duplicate pending event");seen.add(e.eventId);}
 const pending=[...retained];
 for(const c of diff.changes){
  const e={sourceId,observedAt:current.checkedAt,publisherMetadataSha256:current.metadataSha256,resourceId:c.resourceId,period:c.period,action:c.action,classification:c.classification,status:"pending-independent-review",canIngest:false,canPublish:false};
  e.eventId=eventId(e);validatePending(e,sourceId,current.checkedAt);
  if(!seen.has(e.eventId)){seen.add(e.eventId);pending.push(e);}
 }
 if(pending.length>maxPending)deny("pending review limit; preserve prior checkpoint for operator recovery");
 return {schema,sourceId,snapshot:current,pending,newEventCount:pending.length-retained.length,canIngest:false,canPublish:false};
}
