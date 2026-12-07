import {readFileSync,existsSync} from "node:fs";
import {createHash,createPublicKey,verify} from "node:crypto";
import {resolve} from "node:path";
const validPath=p=>/^assets\/media\/oncology\/[a-zA-Z0-9._-]+\.(jpg|jpeg|png|webp|avif)$/i.test(p||"");
const hash=b=>createHash("sha256").update(b).digest("hex");
const nonempty=s=>typeof s==="string"&&s.trim().length>0;
const lowRiskSlots=new Set([5,6,9,12,14,15,18,20,21,22,24,25]);
const reviewedReplacementSourcesV100={"1":{"source":"https://commons.wikimedia.org/wiki/File:Former_pharmacy%2C_shelves_with_medicines.jpg","licence":"cc-by-4.0"},"2":{"source":"https://commons.wikimedia.org/wiki/File:Stethoscope.jpg","licence":"cc-by-sa-4.0"},"3":{"source":"https://commons.wikimedia.org/wiki/File:Consultation_room.jpg","licence":"cc-by-4.0"},"4":{"source":"https://commons.wikimedia.org/wiki/File:Medical_Supplies_on_a_Tray.jpg","licence":"cc-by-sa-4.0"},"5":{"source":"https://commons.wikimedia.org/wiki/File:T_Lymphocyte_-_NIAID.jpg","licence":"cc-by-2.0"},"6":{"source":"https://commons.wikimedia.org/wiki/File:T-cell_killing_cancer_cell.gif","licence":"cc-by-sa-4.0"},"7":{"source":"https://commons.wikimedia.org/wiki/File:Bottle_Filling_Machine.jpg","licence":"cc-by-sa-4.0"},"8":{"source":"https://commons.wikimedia.org/wiki/File:Abf%C3%BCllautomat_1932_SCHOTT.jpg","licence":"cc-by-sa-4.0"},"10":{"source":"https://commons.wikimedia.org/wiki/File:Pharmaceutical_Factory.jpg","licence":"cc-by-sa-4.0"},"11":{"source":"https://commons.wikimedia.org/wiki/File:Manufacturing_warehouse.jpg","licence":"cc-by-sa-4.0"},"13":{"source":"https://commons.wikimedia.org/wiki/File:Laboratory_Microscope.jpg","licence":"cc0"},"14":{"source":"https://commons.wikimedia.org/wiki/File:Package_tracking_barcode_scanner.jpg","licence":"cc-by-sa-2.0"},"16":{"source":"https://commons.wikimedia.org/wiki/File:Dating-a-couple-holding-hands.jpg","licence":"cc-by-sa-4.0"},"17":{"source":"https://commons.wikimedia.org/wiki/File:Vial_by_SCHOTT_Pharma.jpg","licence":"cc-by-sa-4.0"},"19":{"source":"https://commons.wikimedia.org/wiki/File:Wheelchairs_in_a_hospital_corridor.jpg","licence":"cc-by-sa-4.0"},"20":{"source":"https://commons.wikimedia.org/wiki/File:Colorectal_adenocarcinoma_-_pT4a%2C_high_mag.1.jpg","licence":"cc-by-sa-4.0"},"22":{"source":"https://commons.wikimedia.org/wiki/File:Fluorescence_microscopy_of_the_oral_cancer_cells.jpg","licence":"cc-by-4.0"},"23":{"source":"https://commons.wikimedia.org/wiki/File:Patient_room_with_hospital_bed.jpg","licence":"public-domain"},"24":{"source":"https://commons.wikimedia.org/wiki/File:Industrial_warehouse.jpg","licence":"cc-by-sa-4.0"}};
const licenceUrls={"cc-by-2.0":"https://creativecommons.org/licenses/by/2.0/","cc-by-4.0":"https://creativecommons.org/licenses/by/4.0/",unsplash:"https://unsplash.com/license",cc0:"https://creativecommons.org/publicdomain/zero/1.0/", "cc-by-sa-4.0":"https://creativecommons.org/licenses/by-sa/4.0/","cc-by-sa-2.0":"https://creativecommons.org/licenses/by-sa/2.0/", "public-domain":"https://creativecommons.org/publicdomain/mark/1.0/"};
const validHttps=s=>{try {const u=new URL(s);return u.protocol==="https:"&&!u.username&&!u.password;}catch{return false;}};
const sourceAllowed=(s,kind)=>{try{const u=new URL(s);return validHttps(s)&&(kind==="unsplash"?u.hostname==="unsplash.com"&&u.pathname.startsWith("/photos/"):u.hostname==="commons.wikimedia.org"&&u.pathname.startsWith("/wiki/File:"));}catch{return false;}};
export function readOwnerMediaPolicy(root){
 const p=resolve(root,"src/content/oncology-v3/owner-media-policy.json");
 if(!existsSync(p))return {enabled:false};
 try{return JSON.parse(readFileSync(p,"utf8"));}catch{return {enabled:false};}
}
// Signed payload is deliberately independent of the legacy independent-review fields.
// Sign these exact UTF-8 JSON bytes (no trailing newline), with the provisioned Ed25519 key.
export function ownerMediaPayload(a,slot,d){
 return JSON.stringify({version:1,scope:"oncology-v3-public-editorial-media",slot,originalSource:a.source,localPath:d.localPath,sha256:d.sha256,replacementSource:d.replacementSource,licence:d.licence,licenceUrl:d.licenceUrl,sourceEvidence:d.sourceEvidence,territory:d.territory,redistribution:d.redistribution,otherRights:d.otherRights,otherRightsEvidence:d.otherRightsEvidence,credit:d.credit,alt:d.alt,caption:d.caption,changes:d.changes,derivativeLicence:d.derivativeLicence,owner:d.owner,approvedAt:d.approvedAt});
}
function ownerDecision(a,slot,p){
 if(p?.enabled!==true||p.scope!=="oncology-v3-public-editorial-media"||!nonempty(p.owner)||!nonempty(p.publicKeyPem))return null;
 const d=a.ownerMediaDecision,b=a.candidateEvidence?.repositoryBinaryCandidate;
 if(!d||!b||d.owner!==p.owner||d.localPath!==b.path||d.sha256!==b.sha256||d.replacementSource!==b.source)return null;
 if(!lowRiskSlots.has(slot)||[5,6,20].includes(slot)||d.replacementSource===reviewedReplacementSourcesV100[slot]?.source){
  if(d.replacementSource!==reviewedReplacementSourcesV100[slot]?.source||d.licence!==reviewedReplacementSourcesV100[slot]?.licence||d.sourceEvidence!==d.replacementSource)return null;
  let e;try{e=JSON.parse(d.otherRightsEvidence);}catch{return null;}
  if(e.schema!=="oncology-v100-reviewed-replacement"||e.reviewer!==p.owner||e.noIdentifiablePeople!==true||e.noUnresolvedThirdPartyRights!==true||e.editorialFitReviewed!==true||e.licenceReviewed!==true||e.source!==d.replacementSource||e.derivativeSha256!==d.sha256||! /^[a-f0-9]{64}$/.test(e.originalSha256||"")||! /^[a-f0-9]{40}$/.test(e.originalSha1||"")||!Number.isSafeInteger(e.sourceRevision)||e.sourceRevision<1||!nonempty(e.notes))return null;
  if(d.licence==="public-domain"&&!nonempty(e.worldwideGrantEvidence))return null;
 }
 if(!Object.hasOwn(licenceUrls,d.licence)||d.licenceUrl!==licenceUrls[d.licence]||!sourceAllowed(d.replacementSource,d.licence))return null;
 if(d.territory!=="worldwide-including-uk"||d.redistribution!=="commercial-web-and-public-repository"||d.otherRights!=="no-identifiable-subjects-or-unresolved-third-party-rights")return null;
 if(![d.sourceEvidence,d.otherRightsEvidence,d.credit,d.alt,d.caption,d.changes,d.approvedAt].every(nonempty)||!validHttps(d.sourceEvidence)||!Number.isFinite(Date.parse(d.approvedAt)))return null;
 if(d.licence.startsWith("cc-by-sa-")&&d.derivativeLicence!==d.licence)return null;
 if(!nonempty(d.derivativeLicence)||typeof d.signature!=="string"||! /^[A-Za-z0-9+/]{86}==$/.test(d.signature))return null;
 try{
  const key=createPublicKey(p.publicKeyPem);
  if(key.asymmetricKeyType!=="ed25519"||!verify(null,Buffer.from(ownerMediaPayload(a,slot,d)),key,Buffer.from(d.signature,"base64")))return null;
 }catch{return null;}
 return {...a,localPath:d.localPath,sha256:d.sha256,ownerMediaDecision:d,approvalMode:"owner-licensed-editorial"};
}
export function approvedOncologyMedia(root,a,slot,policy=readOwnerMediaPolicy(root)){
 const accepted=a.reviewStatus==="independently-approved"&&a.rightsEvidence?a:ownerDecision(a,slot,policy);
 if(!accepted||!validPath(accepted.localPath)||! /^[a-f0-9]{64}$/.test(accepted.sha256||""))return null;
 try{if(hash(readFileSync(resolve(root,accepted.localPath)))!==accepted.sha256)return null;}catch{return null;}
 return accepted;
}
