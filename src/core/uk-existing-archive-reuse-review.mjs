// Read-only bridge from a publisher inventory to an existing private archive receipt.
// A match prevents unnecessary re-download planning. It is NOT a source-rights grant.
import {compareHistoryInventories} from "./uk-historical-source-inventory.mjs";
const AUGUST=Object.freeze({sourceId:"nhsbsa.epd",period:"2026-08",resourceId:"30b74257-9912-4b54-8990-8eec2a4b7f14",csvSha256:"1a3ee72477c8e999cabd3284544bf370f78eb3045529191c0062bf74c9a1017b",csvBytes:7432815985,archiveSha256:"6b0b99e22968ac2f7eb730511fd3c3b9d59a1e47acd814053c573a8976ca5551",archiveBytes:644232845,versionId:"NvYYWOLeozSJLO72pYHk1Z5EVbHz6YTG"});
const refuse=m=>{throw Error("UK archive reuse review refused: "+m)};
export function assessExistingAugustArchive(inventory,{head,qa}={}){
 compareHistoryInventories(null,inventory);
 if(inventory.sourceId!==AUGUST.sourceId)refuse("wrong source");
 const matching=inventory.resources.filter(r=>r.period===AUGUST.period&&r.classification==="dated-candidate");
 const resource=matching.length===1?matching[0]:null;
 if(!resource||resource.resourceId!==AUGUST.resourceId||resource.publisherAdvertisedSha256!==AUGUST.csvSha256||resource.publisherAdvertisedBytes!==AUGUST.csvBytes)
 return {status:"publisher-resource-changed-or-unresolved",reuseCandidate:false,canIngest:false,canPublish:false,acceptedObservations:0};
 if(!head||head.VersionId!==AUGUST.versionId||head.ContentLength!==AUGUST.archiveBytes||head.ServerSideEncryption!=="AES256"||head.Metadata?.["source-sha256"]!==AUGUST.archiveSha256||head.Metadata?.["data-stage"]!=="quarantine-unapproved")refuse("wrong S3 archive version or quarantine state");
 if(qa?.schema_version!=="npi-private-nhsbsa-epd-full-row-quality-v1"||qa.period!==AUGUST.period||qa.zip_sha256!==AUGUST.archiveSha256||qa.zip_bytes!==AUGUST.archiveBytes||qa.csv_sha256!==AUGUST.csvSha256||qa.csv_bytes!==AUGUST.csvBytes||qa.accepted_observations!==0||qa.source_rights_approved!==false||qa.third_party_terminology_rights_approved!==false||qa.customer_publish_approved!==false||qa.production_promoted!==false||qa.ai_processing_approved!==false||qa.quality?.records!==17754211||qa.matches_independent_private_drive_audit!==true)refuse("invalid or promoted private QA receipt");
 return {status:"existing-quarantined-archive-review-candidate",reuseCandidate:true,sourceId:AUGUST.sourceId,period:AUGUST.period,resourceId:AUGUST.resourceId,archiveVersionId:AUGUST.versionId,archiveBytes:AUGUST.archiveBytes,qaRows:qa.quality.records,fullByteHashRecomputed:false,independentApprovalRequired:true,canIngest:false,canPublish:false,acceptedObservations:0};
}
