// Server-only candidate. No production adapter or activation is supplied.
// runAtomic must serialize session/rights revocations against the audit write.
// confirmRelease must independently read durable audit and current authority.
import { createHash, randomUUID } from "node:crypto";
import { retrieveGovernedEvidence } from "./governed-retrieval.mjs";

const deny = reason => ({contract:"npi.governed-retrieval.v1",state:"abstain",reason,citations:[],decisionAuthority:false,productionAccepted:false,modelInvoked:false});
const sha = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const now = clock => {
  const value = clock();
  if (!Number.isSafeInteger(value) || value < 0) throw Error("invalid clock");
  return value;
};
const validProof = (proof, expected) => proof?.committed === true &&
  proof.eventId === expected.eventId && proof.bindingSha256 === expected.bindingSha256 &&
  proof.auditId === expected.auditId;

export async function retrieveWithAtomicAuthority({request,sessionHandle,server,clock=Date.now}={}) {
  if (typeof server?.runAtomic !== "function" || typeof server?.confirmRelease !== "function")
    return deny("atomic_authority_unbound");
  if (typeof sessionHandle !== "string" || sessionHandle.length < 16 || sessionHandle.length > 512)
    return deny("invalid_request");
  try {
    const started = now(clock), asOf = new Date(started).toISOString(), eventId = randomUUID();
    const query = Object.freeze({module:request?.module,medicineId:request?.medicineId,limit:request?.limit});
    let candidate, expected, invoked = false;
    const commit = await server.runAtomic(async tx => {
      // A retry must start a fresh outer request; never reuse an audit event.
      if (invoked) throw Error("transaction callback repeated");
      invoked = true;
      const methods = ["resolveSession","readCandidates","verifyReceipt","recordBoundAccess"];
      if (!methods.every(k => typeof tx?.[k] === "function")) throw Error("incomplete transaction");
      const receipts = new Map();
      const authority = {
        resolveSession: handle => tx.resolveSession(handle),
        readCandidates: scope => tx.readCandidates(scope),
        verifyReceipt: async scope => {
          const proof = await tx.verifyReceipt(scope);
          if (proof?.receiptId) receipts.set(proof.receiptId, {scope:structuredClone(scope),proof:structuredClone(proof)});
          return proof;
        },
        recordAccess: async scope => {
          const currentTime = now(clock);
          if (currentTime < started || currentTime - started > 5000) return null;
          const checked = [];
          for (const row of scope.evidence) {
            const previous = receipts.get(row.receiptId);
            if (!previous) return null;
            const latest = await tx.verifyReceipt({...previous.scope,asOf:new Date(currentTime).toISOString()});
            if (!latest || latest.revoked !== false || latest.rightsApproved !== true ||
                latest.expiresAt !== previous.proof.expiresAt ||
                Date.parse(latest.expiresAt) <= currentTime || sha(latest) !== sha(previous.proof)) return null;
            checked.push({receiptId:row.receiptId,proofSha256:sha(latest)});
          }
          const bindingSha256 = sha([eventId,scope,checked]);
          // The server transaction must enforce write-conflict/locking semantics
          // for the session and every receipt revision, not merely snapshot reads.
          const audit = await tx.recordBoundAccess({eventId,bindingSha256,scope,checked,sessionHandle});
          if (!audit || audit.committed !== true || audit.eventId !== eventId ||
              audit.bindingSha256 !== bindingSha256 || typeof audit.auditId !== "string") return null;
          expected = {eventId,bindingSha256,auditId:audit.auditId};
          return {committed:true,auditId:audit.auditId};
        }
      };
      candidate = await retrieveGovernedEvidence({request:query,sessionHandle,asOf,authority});
      // Throw on denial so an in-flight audit is rolled back.
      if (candidate.state !== "candidate_retrieval" || !expected) throw Error("retrieval denied");
      return expected;
    });
    if (!candidate || !expected || !validProof(commit,expected)) return deny("atomic_commit_unverified");
    const durable = await server.confirmRelease({...expected,sessionHandle});
    const ended = now(clock);
    if (!validProof(durable,expected) || durable.authorityCurrent !== true ||
        durable.rightsCurrent !== true || ended < started || ended-started > 5000)
      return deny("durable_release_unverified");
    return candidate;
  } catch {
    return deny("atomic_retrieval_denied");
  }
}
