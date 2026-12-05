/**
 * Default-OFF Atlas transaction adapter for atomic-retrieval-authority.
 * No connection, collection creation, credentials or production route.
 * The independently controlled session and signed-rights readers MUST use the
 * same revision fences as revocation writers. No unsigned grants are accepted
 * by configuration; the deployment reviewer must attest the reader bindings.
 */
import { createHash, randomUUID } from "node:crypto";

const DB = "novapharm_intelligence_production";
const ACTION = "medicine_evidence.governed_retrieval";
const ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{2,127}$/u;
const SHA = /^[a-f0-9]{64}$/u;
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u;
const id = value => typeof value === "string" && ID.test(value);
const digest = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const deny = () => { throw Error("Atlas retrieval authority denied"); };
const majority = { readConcern: { level: "majority" }, readPreference: "primary" };
const same = (a, b) => digest(a) === digest(b);
const fenceValid = f => f && id(f.key) && id(f.revision) && id(f.tenantId);
const filter = f => ({ _id: f.key, revision: f.revision, tenant_id: f.tenantId, active: true });
const binding = (eventId, scope, checked) => digest([eventId, scope, checked]);

export function createAtlasRetrievalAuthority({
  client, database, enabled = false, resolveVerifiedSession,
  readAcceptedCandidates, resolveSignedReceipt, clock = Date.now
} = {}) {
  if (enabled !== true || database?.databaseName !== DB ||
      typeof database.collection !== "function" || typeof client?.startSession !== "function" ||
      [resolveVerifiedSession, readAcceptedCandidates, resolveSignedReceipt, clock].some(f => typeof f !== "function")) deny();
  const fences = database.collection("npi_retrieval_authority_fences");
  const audits = database.collection("npi_audit_events");
  if (typeof fences?.updateOne !== "function" || typeof fences?.findOne !== "function" ||
      typeof audits?.insertOne !== "function" || typeof audits?.findOne !== "function") deny();

  async function runAtomic(work) {
    if (typeof work !== "function") deny();
    const session = client.startSession();
    let started = false;
    try {
      session.startTransaction({readConcern:{level:"snapshot"},writeConcern:{w:"majority",j:true},readPreference:"primary"});
      started = true;
      let principal, recorded;
      const proofs = new Map();
      const tx = {
        async resolveSession(handle) {
          const current = await resolveVerifiedSession(handle, {session});
          if (!fenceValid(current?.fence) || current.context?.tenantId !== current.fence.tenantId) return null;
          if (principal && (!same(principal.fence,current.fence) ||
              principal.context.subjectId !== current.context.subjectId)) return null;
          principal = structuredClone(current);
          return structuredClone(current.context);
        },
        async readCandidates(scope) {
          if (!principal || principal.context.active !== true || principal.context.mfaVerified !== true ||
              principal.context.tenantId !== scope.tenantId || !principal.context.modules?.includes(scope.module) ||
              scope.purpose !== "internal-research" || !Number.isSafeInteger(scope.limit) || scope.limit < 1 || scope.limit > 10) deny();
          return readAcceptedCandidates(structuredClone(scope), {session});
        },
        async verifyReceipt(scope) {
          if (!principal || scope.tenantId !== principal.context.tenantId) return null;
          const current = await resolveSignedReceipt(structuredClone(scope), {session});
          if (!fenceValid(current?.fence) || current.fence.tenantId !== scope.tenantId ||
              !id(current.proof?.receiptId) || current.proof.tenantId !== scope.tenantId) return null;
          const previous = proofs.get(current.proof.receiptId);
          if (previous && (!same(previous.fence,current.fence) || !same(previous.proof,current.proof))) return null;
          proofs.set(current.proof.receiptId,structuredClone({scope,fence:current.fence,proof:current.proof}));
          return structuredClone(current.proof);
        },
        async recordBoundAccess({eventId,bindingSha256,scope,checked}) {
          if (recorded || !principal || !UUID.test(eventId) || !SHA.test(bindingSha256) ||
              scope.subjectId !== principal.context.subjectId || scope.tenantId !== principal.context.tenantId ||
              scope.purpose !== "internal-research" || !Array.isArray(checked) || checked.length < 1 ||
              checked.length > 10 || checked.length !== scope.evidence?.length ||
              binding(eventId,scope,checked) !== bindingSha256) deny();
          const locked = new Map([[principal.fence.key,principal.fence]]);
          const receiptChecks = [];
          for (const [i,entry] of checked.entries()) {
            const current = proofs.get(entry.receiptId);
            const evidence = scope.evidence[i];
            if (!current || evidence.receiptId !== entry.receiptId ||
                current.proof.evidenceId !== evidence.evidenceId || current.proof.sha256 !== evidence.sha256 ||
                current.proof.revoked !== false || current.proof.rightsApproved !== true ||
                digest(current.proof) !== entry.proofSha256) deny();
            const old = locked.get(current.fence.key);
            if (old && !same(old,current.fence)) deny();
            locked.set(current.fence.key,current.fence);
            receiptChecks.push({scope:current.scope,fence:current.fence,proofSha256:entry.proofSha256});
          }
          // Every writer of a revocation must update the same fence document.
          // Snapshot reads alone do not provide this conflict guarantee.
          for (const f of locked.values()) {
            const result = await fences.updateOne(filter(f),{$inc:{retrieval_serial:1}},{session,upsert:false});
            if (result?.acknowledged !== true || result.matchedCount !== 1 || result.modifiedCount !== 1) deny();
          }
          const auditId = randomUUID();
          const timestamp = new Date(clock()).toISOString();
          // Explicit allowlist: never persist the raw session handle or excerpts.
          const row = {workspace_id:scope.tenantId,event_id:eventId,audit_id:auditId,
            binding_sha256:bindingSha256,action:ACTION,recorded_at:timestamp,
            scope:structuredClone(scope),checked:structuredClone(checked),
            session_fence:structuredClone(principal.fence),receipt_checks:receiptChecks,
            customer_publish_approved:false};
          const result = await audits.insertOne(row,{session});
          if (result?.acknowledged !== true || result.insertedId == null) deny();
          recorded = {eventId,bindingSha256,auditId};
          return {committed:true,...recorded};
        }
      };
      const expected = await work(Object.freeze(tx));
      if (!recorded || !same(recorded,expected)) deny();
      await session.commitTransaction();
      started = false;
      return {committed:true,...recorded};
    } catch (error) {
      if (started) await session.abortTransaction().catch(()=>{});
      throw error;
    } finally {
      await session.endSession();
    }
  }

  async function confirmRelease({eventId,bindingSha256,auditId,sessionHandle} = {}) {
    if (!UUID.test(eventId ?? "") || !UUID.test(auditId ?? "") || !SHA.test(bindingSha256 ?? "") ||
        typeof sessionHandle !== "string" || sessionHandle.length < 16 || sessionHandle.length > 512) return null;
    let session, started = false;
    try {
      const initial = await resolveVerifiedSession(sessionHandle,majority);
      if (!fenceValid(initial?.fence) || initial.context?.active !== true || initial.context.mfaVerified !== true ||
          initial.context.tenantId !== initial.fence.tenantId) return null;
      const selector = {workspace_id:initial.context.tenantId,event_id:eventId,
        audit_id:auditId,binding_sha256:bindingSha256,action:ACTION};
      // Independently verify the previous majority-committed receipt before opening
      // a second transaction for the final joint authority decision.
      const durable = await audits.findOne(selector,majority);
      if (!durable) return null;
      session = client.startSession();
      session.startTransaction({readConcern:{level:"snapshot"},writeConcern:{w:"majority",j:true},readPreference:"primary"});
      started = true;
      const current = await resolveVerifiedSession(sessionHandle,{session});
      if (!same(initial,current)) deny();
      const row = await audits.findOne(selector,{session});
      if (!row || !same(durable,row) || row.customer_publish_approved !== false ||
          !same(row.session_fence,current.fence) ||
          row.scope?.subjectId !== current.context.subjectId || row.scope?.tenantId !== current.context.tenantId ||
          row.scope?.purpose !== "internal-research" || current.context.purpose !== "internal-research" ||
          !Array.isArray(current.context.modules) || !current.context.modules.includes(row.scope.module) ||
          !Array.isArray(row.checked) || !Array.isArray(row.receipt_checks) || !Array.isArray(row.scope.evidence) ||
          row.checked.length < 1 || row.checked.length > 10 || row.receipt_checks.length !== row.checked.length ||
          row.scope.evidence.length !== row.checked.length || binding(eventId,row.scope,row.checked) !== bindingSha256) deny();
      const locks = new Map([[current.fence.key,current.fence]]);
      const expiry = [];
      for (const [i,item] of row.receipt_checks.entries()) {
        const check = row.checked[i], evidence = row.scope.evidence[i];
        if (!fenceValid(item?.fence) || !item.scope || item.scope.tenantId !== current.context.tenantId ||
            item.fence.tenantId !== current.context.tenantId || item.scope.medicineId !== row.scope.medicineId ||
            item.scope.module !== row.scope.module || item.scope.purpose !== row.scope.purpose ||
            item.scope.evidenceId !== evidence.evidenceId || item.scope.sha256 !== evidence.sha256 ||
            check.receiptId !== evidence.receiptId || item.proofSha256 !== check.proofSha256) deny();
        const proof = await resolveSignedReceipt({...item.scope,asOf:new Date(clock()).toISOString()},{session});
        const expires = Date.parse(proof?.proof?.expiresAt);
        if (!same(proof?.fence,item.fence) || !proof?.proof || proof.proof.revoked !== false ||
            proof.proof.rightsApproved !== true || proof.proof.tenantId !== current.context.tenantId ||
            proof.proof.receiptId !== check.receiptId || !Number.isFinite(expires) || expires <= clock() ||
            digest(proof.proof) !== item.proofSha256) deny();
        const old = locks.get(item.fence.key);
        if (old && !same(old,item.fence)) deny();
        locks.set(item.fence.key,item.fence);
        expiry.push(expires);
      }
      // A single transaction fences every current session/rights revision, not
      // a series of independently timed majority reads. Revocation writers must
      // use these same fence documents. No upserts or authority grants.
      for (const f of locks.values()) {
        const result = await fences.updateOne(filter(f),{$inc:{retrieval_serial:1}},{session,upsert:false});
        if (result?.acknowledged !== true || result.matchedCount !== 1 || result.modifiedCount !== 1) deny();
      }
      if (expiry.some(t=>t<=clock()) || !same(await resolveVerifiedSession(sessionHandle,{session}),current)) deny();
      await session.commitTransaction();
      started = false;
      if (expiry.some(t=>t<=clock())) return null;
      return {committed:true,eventId,bindingSha256,auditId,authorityCurrent:true,rightsCurrent:true};
    } catch {
      if (started) await session.abortTransaction().catch(()=>{});
      return null;
    } finally {
      if (session) await session.endSession();
    }
  }
  return Object.freeze({runAtomic,confirmRelease});
}
