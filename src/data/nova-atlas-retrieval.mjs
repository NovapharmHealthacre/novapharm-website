import { createHash } from "node:crypto";
import { validateNovaNormalizedEvidencePair } from "../core/ai/nova-governed-medicine-answer.mjs";
// Private read-only candidate for the existing governed medicine-answer contract.
// Handles are bound by an independently reviewed server identity. No connection,
// schema creation, source approval, vector search or public route is performed.
const deny = () => Object.assign(new Error("NOVA Atlas read denied"), { code: "nova_atlas_read_denied" });
const WORKSPACE = /^[a-z0-9][a-z0-9_-]{2,63}$/u;
const ID = /^[A-Za-z0-9][A-Za-z0-9._:/-]{1,127}$/u;
const PURPOSE = "external_ai_medicine_answer";
// The first-country admission store and its rights collection have a different
// schema and purpose. A normalized, independently approved read model is required.
const rawPrivateCollections = new Set(["npi_medicine_evidence", "npi_source_rights"]);
const rawPrivateHandle = collection => rawPrivateCollections.has(collection?.collectionName);
const scalar = (x, re) => typeof x === "string" && re.test(x);
const evidenceFields = ["workspaceId","medicineId","id","sourceId","sourceVersion","acceptanceStatus","isSample",
  "verifiedByEvidenceAuthority","acceptanceReceiptSha256","evidenceType","provenanceSha256","title","passage","sourceUrl","recordContentSha256"];
const rightFields = ["workspaceId","sourceId","sourceVersion","status","revokedAt","verifiedByRightsAuthority",
  "externalAiMedicineAnswerApproved","rightsRevision","approvalRecordSha256","reviewedBy","reviewedAt","approvedPublisherHosts",
  "allowedPurposes","validFrom","validUntil"];
const projection = keys => Object.fromEntries([["_id",0], ...keys.map(key => [key,1])]);
const safeRow = (row, fields) => row && typeof row === "object" && !Array.isArray(row) &&
  Object.keys(row).every(key => fields.includes(key));
async function read(collection, filter, fields, max) {
  const cursor = collection.find(filter, { projection: projection(fields), maxTimeMS: 3000 });
  if (typeof cursor?.limit !== "function") throw deny();
  const bounded = cursor.limit(max + 1);
  if (typeof bounded?.toArray !== "function") throw deny();
  const rows = await bounded.toArray();
  if (!Array.isArray(rows) || rows.length > max || rows.some(row => !safeRow(row, fields))) throw deny();
  // Snapshot before asking the external admission/rights service to sign a row.
  // The cursor or shared cache must not be able to mutate signed content while
  // a receipt or the final session revalidation is awaited.
  return rows.map(row => {
    const copy = structuredClone(row);
    for (const key of Object.keys(copy)) {
      const value = copy[key];
      if (Array.isArray(value)) {
        if (!value.every(item => typeof item === "string")) throw deny();
        Object.freeze(value);
      } else if (value != null && !["string", "boolean", "number"].includes(typeof value)) {
        throw deny();
      }
    }
    return Object.freeze(copy);
  });
}
export function createNovaAtlasRetrieval({
  enabled = false, workspaceId, evidenceCollection, rightsCollection,
  verifyEvidenceAdmission, verifySignedRight, verifySession
} = {}) {
  if (enabled !== true || !scalar(workspaceId, WORKSPACE) ||
      typeof evidenceCollection?.find !== "function" || typeof rightsCollection?.find !== "function" ||
      rawPrivateHandle(evidenceCollection) || rawPrivateHandle(rightsCollection) ||
      [verifyEvidenceAdmission, verifySignedRight, verifySession].some(f => typeof f !== "function")) throw deny();
  async function session(requestedWorkspace) {
    if (requestedWorkspace !== workspaceId || await verifySession({ workspaceId }) !== true) throw deny();
  }
  async function loadAcceptedEvidence({ workspaceId: requestedWorkspace, medicineId, limit } = {}) {
    if (!scalar(medicineId, ID) || !Number.isInteger(limit) || limit < 1 || limit > 8) throw deny();
    await session(requestedWorkspace);
    const rows = await read(evidenceCollection, { workspaceId, medicineId, acceptanceStatus: "accepted",
      isSample: false, evidenceType: "observed_fact" }, evidenceFields, limit);
    const ids = new Set();
    for (const row of rows) {
      if (row.workspaceId !== workspaceId || row.medicineId !== medicineId ||
          row.acceptanceStatus !== "accepted" || row.isSample !== false || row.evidenceType !== "observed_fact" ||
          !scalar(row.id, ID) || ids.has(row.id) || await verifyEvidenceAdmission(row) !== true) throw deny();
      ids.add(row.id);
    }
    await session(requestedWorkspace);
    return rows;
  }
  async function resolveSourceRight({ workspaceId: requestedWorkspace, sourceId, sourceVersion, purpose } = {}) {
    if (!scalar(sourceId, ID) || !scalar(sourceVersion, ID) || purpose !== PURPOSE) throw deny();
    await session(requestedWorkspace);
    const rows = await read(rightsCollection, { workspaceId, sourceId, sourceVersion }, rightFields, 1);
    const grant = rows[0];
    if (!grant) return null;
    if (grant.workspaceId !== workspaceId || grant.sourceId !== sourceId || grant.sourceVersion !== sourceVersion ||
        grant.status !== "active" || grant.revokedAt != null ||
        !Array.isArray(grant.allowedPurposes) || !grant.allowedPurposes.includes(PURPOSE) ||
        await verifySignedRight(grant) !== true) throw deny();
    await session(requestedWorkspace);
    // Parent medicine-answer contract still validates dates, publisher,
    // content fingerprints, rights revisions and coherent revocation state.
    return grant;
  }
  return Object.freeze({ loadAcceptedEvidence, resolveSourceRight });
}

// Source-only projection contract. The trusted operator supplies independently
// reviewed content and exact resource-level rights, never inferred text or grants.
// The two verifiers must be externally owned, current and cryptographically
// bound to the complete frozen subject. No collection is written or created here.
export function createNovaNormalizedEvidenceReadModel({enabled=false,workspaceId,
  verifyLineageAdmission,verifyResourceExternalAiRight,clock=Date.now}={}) {
  if(enabled!==true||!scalar(workspaceId,WORKSPACE)||
     [verifyLineageAdmission,verifyResourceExternalAiRight,clock].some(v=>typeof v!=="function"))throw deny();
  const sha=v=>typeof v==="string"&&/^[a-f0-9]{64}$/u.test(v);
  const exact=(v,keys)=>safeRow(v,keys)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
  const snapshot=v=>{
    const copy=structuredClone(v);
    for(const value of Object.values(copy)){
      if(Array.isArray(value)){
        if(!value.every(x=>typeof x==="string"))throw deny();
        Object.freeze(value);
      }else if(value!==null&&!["string","boolean","number"].includes(typeof value))throw deny();
    }
    return Object.freeze(copy);
  };
  const lineageKeys=["workspaceId","medicineId","sourceId","sourceVersion","resourceId","resourceSha256",
    "rowId","provenanceSha256","manifestSha256","transactionId","identityRevision","privateRightsRevision",
    "privateAdmissionStatus","customerPublishApproved"];
  const approvalKeys=["workspaceId","sourceId","sourceVersion","resourceId","resourceSha256","manifestSha256",
    "rowId","recordContentSha256","rightsRevision","approvalRecordSha256","purpose"];
  return Object.freeze({
    async project(input) {
      if(!exact(input,["lineage","evidence","right","resourceApproval"])||
         !exact(input.lineage,lineageKeys)||!exact(input.evidence,evidenceFields)||
         !exact(input.right,rightFields)||!exact(input.resourceApproval,approvalKeys))throw deny();
      const lineage=snapshot(input.lineage), evidence=snapshot(input.evidence),
        right=snapshot(input.right), resourceApproval=snapshot(input.resourceApproval);
      const subject=Object.freeze({lineage,evidence,right,resourceApproval});
      const valid=now=>Number.isSafeInteger(now)&&now>=0&&
        lineage.workspaceId===workspaceId&&
        [lineage.medicineId,lineage.sourceId,lineage.sourceVersion,lineage.resourceId,lineage.rowId,
          lineage.transactionId,lineage.identityRevision,lineage.privateRightsRevision,
          evidence.id,right.rightsRevision,right.reviewedBy].every(v=>scalar(v,ID))&&
        [lineage.resourceSha256,lineage.provenanceSha256,lineage.manifestSha256].every(sha)&&
        lineage.privateAdmissionStatus==="privately_admitted_not_published"&&lineage.customerPublishApproved===false&&
        evidence.id===lineage.rowId&&evidence.sourceId===lineage.sourceId&&evidence.sourceVersion===lineage.sourceVersion&&
        evidence.provenanceSha256===lineage.provenanceSha256&&
        validateNovaNormalizedEvidencePair({row:evidence,grant:right,workspaceId,medicineId:lineage.medicineId,now})&&
        resourceApproval.workspaceId===workspaceId&&resourceApproval.sourceId===lineage.sourceId&&
        resourceApproval.sourceVersion===lineage.sourceVersion&&resourceApproval.resourceId===lineage.resourceId&&
        resourceApproval.resourceSha256===lineage.resourceSha256&&resourceApproval.manifestSha256===lineage.manifestSha256&&
        resourceApproval.rowId===lineage.rowId&&resourceApproval.recordContentSha256===evidence.recordContentSha256&&
        resourceApproval.rightsRevision===right.rightsRevision&&
        resourceApproval.approvalRecordSha256===right.approvalRecordSha256&&resourceApproval.purpose===PURPOSE;
      const before=clock();
      if(!valid(before)||await verifyLineageAdmission(subject)!==true||
        await verifyResourceExternalAiRight(subject)!==true)throw deny();
      const after=clock();
      if(after<before||!valid(after))throw deny();
      // Keep linkage with projection. This is not a source-wide grant or
      // publication receipt. Storage and per-request revocation are separate.
      return Object.freeze({contract:"nova.normalized-evidence-candidate.v1",...subject,
        productionCertified:false,customerPublishApproved:false});
    }
  });
}


// Dedicated normalized packet store; no fallback to raw admission or to a
// source-wide grant. Each instance is scoped to exactly one question.
export function createNovaNormalizedQuestionRetrieval({enabled=false,workspaceId,medicineId,
  packetCollection,verifySession,verifyLineageAdmission,verifyResourceExternalAiRight,
  verifyCurrentSnapshot,clock=Date.now}={}) {
  if(enabled!==true||!scalar(workspaceId,WORKSPACE)||!scalar(medicineId,ID)||
     packetCollection?.collectionName!=="npi_nova_normalized_evidence"||
     typeof packetCollection.find!=="function"||
     [verifySession,verifyCurrentSnapshot].some(f=>typeof f!=="function"))throw deny();
  const model=createNovaNormalizedEvidenceReadModel({enabled:true,workspaceId,
    verifyLineageAdmission,verifyResourceExternalAiRight,clock});
  let admitted=null,requestedLimit=0,started=false;
  const session=async()=>{if(await verifySession({workspaceId})!==true)throw deny();};
  async function readPackets(limit) {
    await session();
    const cursor=packetCollection.find({"lineage.workspaceId":workspaceId,"lineage.medicineId":medicineId},
      {projection:{_id:0,lineage:1,evidence:1,right:1,resourceApproval:1},maxTimeMS:3000});
    const bounded=cursor?.limit?.(limit+1);
    if(typeof bounded?.toArray!=="function")throw deny();
    const rows=await bounded.toArray();
    if(!Array.isArray(rows)||!rows.length||rows.length>limit)throw deny();
    // Detach the entire batch before awaiting any external authority.
    const batch=structuredClone(rows), packets=[], ids=new Set(), grants=new Map();
    for(const raw of batch){
      const packet=await model.project(raw);
      if(packet.lineage.medicineId!==medicineId||ids.has(packet.evidence.id))throw deny();
      ids.add(packet.evidence.id);
      const key=JSON.stringify([packet.evidence.sourceId,packet.evidence.sourceVersion]);
      const previous=grants.get(key);
      // The existing answer contract resolves by source/version; ambiguous
      // grants deny rather than widening a resource-specific permission.
      if(previous&&JSON.stringify(previous)!==JSON.stringify(packet.right))throw deny();
      grants.set(key,packet.right);
      packets.push(packet);
    }
    packets.sort((a,b)=>a.evidence.id.localeCompare(b.evidence.id));
    await session();
    return Object.freeze(packets);
  }
  async function loadAcceptedEvidence(query={}) {
    if(started||query.workspaceId!==workspaceId||query.medicineId!==medicineId||
       !Number.isInteger(query.limit)||query.limit<1||query.limit>8)throw deny();
    started=true;requestedLimit=query.limit;
    admitted=await readPackets(requestedLimit);
    return admitted.map(p=>p.evidence);
  }
  async function resolveSourceRight(query={}) {
    if(!admitted||query.workspaceId!==workspaceId||query.purpose!==PURPOSE||
       !scalar(query.sourceId,ID)||!scalar(query.sourceVersion,ID))throw deny();
    await session();
    return admitted.find(p=>p.evidence.sourceId===query.sourceId&&p.evidence.sourceVersion===query.sourceVersion)?.right??null;
  }
  async function verifyCurrentAuthority(authoritySnapshot) {
    try {
      if(!admitted||authoritySnapshot?.workspaceId!==workspaceId)return false;
      const current=await readPackets(requestedLimit);
      if(JSON.stringify(current)!==JSON.stringify(admitted))return false;
      // Require one coherent signed decision over the complete exact batch,
      // not just independent checks on individual source versions.
      const subject=Object.freeze({authority:structuredClone(authoritySnapshot),
        medicineId,packets:admitted});
      if(await verifyCurrentSnapshot(subject)!==true)return false;
      await session();
      const now=clock();
      return admitted.every(p=>validateNovaNormalizedEvidencePair({row:p.evidence,grant:p.right,
        workspaceId,medicineId,now}));
    }catch{return false;}
  }
  return Object.freeze({loadAcceptedEvidence,resolveSourceRight,verifyCurrentAuthority});
}


// Proposed private collection/index contract. Never install indexes here.
const normalizedIndexKeys=Object.freeze({"lineage.workspaceId":1,"lineage.medicineId":1,"evidence.id":1});
const normalizedIndexName="nova_normalized_workspace_medicine_record_unique";
export const novaNormalizedPersistenceSpec=Object.freeze({
  databaseName:"novapharm_intelligence_production",collectionName:"npi_nova_normalized_evidence",
  indexName:normalizedIndexName,keys:normalizedIndexKeys,unique:true
});
const matchingKeys=key=>key&&JSON.stringify(Object.entries(key))===JSON.stringify(Object.entries(normalizedIndexKeys));
// Prepare an immutable write intent only. A separately approved transaction
// executor must verify the intent, independently recheck authority and rights,
// commit the insert and audit atomically, and read back. No write method here.
export function createNovaNormalizedPersistencePreparation({enabled=false,workspaceId,packetCollection,
  verifySession,verifyLineageAdmission,verifyResourceExternalAiRight,verifyPersistenceAuthority,clock=Date.now}={}) {
  if(enabled!==true||packetCollection?.dbName!==novaNormalizedPersistenceSpec.databaseName||
     packetCollection?.collectionName!==novaNormalizedPersistenceSpec.collectionName||
     typeof packetCollection.listIndexes!=="function"||
     [verifySession,verifyPersistenceAuthority].some(f=>typeof f!=="function"))throw deny();
  const model=createNovaNormalizedEvidenceReadModel({enabled:true,workspaceId,
    verifyLineageAdmission,verifyResourceExternalAiRight,clock});
  async function preflight(){
    const indexes=await packetCollection.listIndexes().toArray();
    if(!Array.isArray(indexes)||indexes.length>32)throw deny();
    const related=indexes.filter(i=>i?.name===normalizedIndexName||matchingKeys(i?.key));
    if(related.length!==1)throw deny();
    const i=related[0];
    if(i.name!==normalizedIndexName||!matchingKeys(i.key)||i.unique!==true||i.sparse===true||
       i.hidden===true||i.partialFilterExpression!=null||i.expireAfterSeconds!=null||
       (i.collation!=null&&i.collation.locale!=="simple"))throw deny();
  }
  return Object.freeze({async prepare(input){
    if(await verifySession({workspaceId})!==true)throw deny();
    await preflight();
    const packet=await model.project(input);
    const document=Object.freeze({lineage:packet.lineage,evidence:packet.evidence,
      right:packet.right,resourceApproval:packet.resourceApproval});
    const documentSha256=createHash("sha256").update(JSON.stringify(document)).digest("hex");
    const intent=Object.freeze({contract:"nova.normalized-insert-intent.v1",
      namespace:Object.freeze({databaseName:novaNormalizedPersistenceSpec.databaseName,
        collectionName:novaNormalizedPersistenceSpec.collectionName}),
      operation:"insert_only",documentSha256,document,
      selector:Object.freeze({"lineage.workspaceId":workspaceId,"lineage.medicineId":packet.lineage.medicineId,
        "evidence.id":packet.evidence.id}),indexName:normalizedIndexName,
      customerPublishApproved:false,productionCertified:false});
    if(await verifyPersistenceAuthority(intent)!==true)throw deny();
    await preflight();
    // A rights decision can change during the separate persistence-authority await.
    const current=await model.project(document);
    if(JSON.stringify({lineage:current.lineage,evidence:current.evidence,right:current.right,resourceApproval:current.resourceApproval})!==JSON.stringify(document)||
       await verifySession({workspaceId})!==true||
       !validateNovaNormalizedEvidencePair({row:document.evidence,grant:document.right,
         workspaceId,medicineId:packet.lineage.medicineId,now:clock()}))throw deny();
    return Object.freeze({intent,committed:false,requiresIndependentTransactionApproval:true});
  }});
}
