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
