// Review-only training interface. No network, credentials, job submission,
// model weight changes, data lake reads, or provider invocation.
import { createHash } from "node:crypto";
const DIGEST = /^sha256:[a-f0-9]{64}$/u;
const bounded = (v,min,max) => Number.isSafeInteger(v) && v>=min && v<=max;
const tasks = Object.freeze({
  "data-quality":"Design deterministic schema, missingness, duplicate and leakage checks.",
  "data-transformation":"Design reproducible normalization and feature transformations.",
  "training-code":"Propose a bounded training script for a separate small model, with reproducibility checks.",
  "evaluation":"Propose held-out evaluation, abstention, error analysis and comparison to a baseline."
});
const keys = ["task","datasetDigest","targetModelDigest","dataClass","containsPersonalData","externalAiRightsApproved","globalProcessingApproved","exampleCount","inputTokensPerExample","outputTokensPerExample","availableMicros"];
const blocked = reason => Object.freeze({status:"blocked",reason,executionEnabled:false});
export function prepareErgoTrainingPlan(input) {
  if (!input || typeof input!=="object" || Array.isArray(input) ||
      ![Object.prototype,null].includes(Object.getPrototypeOf(input))) return blocked("invalid-metadata");
  const own=Object.getOwnPropertyDescriptors(input);
  if (Reflect.ownKeys(own).length!==keys.length || keys.some(k=>!Object.hasOwn(own,k)||!Object.hasOwn(own[k],"value"))) return blocked("invalid-metadata");
  const p=Object.fromEntries(keys.map(k=>[k,own[k].value]));
  if (typeof p.task!=="string"||!Object.hasOwn(tasks,p.task)||typeof p.datasetDigest!=="string"||!DIGEST.test(p.datasetDigest)||
      typeof p.targetModelDigest!=="string"||!DIGEST.test(p.targetModelDigest)) return blocked("invalid-task-or-version");
  if (p.dataClass!=="public-nonpersonal"||p.containsPersonalData!==false||
      p.externalAiRightsApproved!==true||p.globalProcessingApproved!==true) return blocked("data-or-rights-not-admitted");
  if (!bounded(p.exampleCount,1,10000)||!bounded(p.inputTokensPerExample,1,4096)||
      !bounded(p.outputTokensPerExample,1,380)||!bounded(p.availableMicros,0,30000000)) return blocked("invalid-cost-envelope");
  // Published standard token prices: 1 and 3 USD per million tokens.
  // These are planning assumptions, not verified billing or an authorization.
  const estimatedMicros=p.exampleCount*(p.inputTokensPerExample+3*p.outputTokensPerExample);
  if (estimatedMicros>p.availableMicros) return blocked("budget-estimate-exceeds-envelope");
  const plan=Object.freeze({
    task:p.task, datasetDigest:p.datasetDigest,targetModelDigest:p.targetModelDigest,
    exampleCount:p.exampleCount,inputTokensPerExample:p.inputTokensPerExample,
    outputTokensPerExample:p.outputTokensPerExample,estimatedMicros
  });
  // The only prompt material is a fixed task description and bounded counts.
  // No customer text, dataset contents, record IDs or confidential code is sent.
  const advisoryPrompt=tasks[p.task]+" Use only synthetic examples; no clinical recommendations, no network calls or deployment. Return a reviewable plan with tests. Proposed sample limit: "+p.exampleCount+".";
  const planSha256=createHash("sha256").update(JSON.stringify(plan)).digest("hex");
  return Object.freeze({status:"review-only",executionEnabled:false,
    provider:"amazon-bedrock",modelId:"global.amazon.ergo-1.0",region:"eu-north-1",
    plan,planSha256,advisoryPrompt,trainingEngine:"separate-approved-training-job",
    humanReviewRequired:true,independentAuthorizationRequired:true,
    costIsEstimateOnly:true,weightsUpdated:false});
}
