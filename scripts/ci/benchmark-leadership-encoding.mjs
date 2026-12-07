import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

assert.equal(process.env.GITHUB_ACTIONS, "true");
assert.equal(process.env.GITHUB_EVENT_NAME, "pull_request");
assert.equal(process.env.GITHUB_WORKFLOW, "Production readiness");
assert.equal(process.env.RUNNER_ENVIRONMENT, "github-hosted");
assert.equal(process.env.GITHUB_JOB, "verify");

const root = fileURLToPath(new URL("../../", import.meta.url));
const generator = path.join(root, "scripts", "materialize-leadership-media.mjs");
const configPath = path.join("config","leadership-media.json");
const configBytes = await fs.readFile(path.join(root,configPath));
const configuration = JSON.parse(configBytes);
const temporary = await fs.mkdtemp(path.join(os.tmpdir(), "leadership-actual-benchmark-"));
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const formats = ["avif","webp","jpg"];
function safeRelative(value) {
  assert.ok(typeof value === "string" && !path.isAbsolute(value) && !value.split(/[\\/]/).includes(".."));
  return value;
}
async function trial(workers) {
  const cwd = path.join(temporary, "workers-" + workers);
  const runnerTemp = path.join(cwd, "receipt");
  await fs.mkdir(runnerTemp,{recursive:true});
  await fs.mkdir(path.join(cwd,"config"),{recursive:true});
  await fs.writeFile(path.join(cwd,configPath),configBytes);
  for (const portrait of configuration.portraits) {
    const master = safeRelative(portrait.master);
    safeRelative(portrait.outputBase);
    const bytes = await fs.readFile(path.join(root,master));
    assert.equal(digest(bytes),portrait.masterSha256);
    await fs.mkdir(path.dirname(path.join(cwd,master)),{recursive:true});
    await fs.writeFile(path.join(cwd,master),bytes);
  }
  const started=performance.now();
  const result=spawnSync(process.execPath,[generator],{
    cwd, env:{...process.env,RUNNER_TEMP:runnerTemp,NOVAPHARM_LEADERSHIP_ENCODERS:String(workers)}, encoding:"utf8",timeout:240000
  });
  const elapsedMs=Math.round(performance.now()-started);
  assert.ifError(result.error);
  assert.equal(result.status,0,result.stderr);
  const count=configuration.portraits.reduce((total,p)=>total+p.widths.length*formats.length,0);
  assert.match(result.stdout,new RegExp("Leadership derivatives: "+count+" encoded, 0 reused"));
  assert.match(result.stdout,new RegExp("Leadership encoding workers: "+workers+";"));
  const records=[];
  for (const portrait of configuration.portraits) for (const width of portrait.widths) for (const format of formats) {
    const output=safeRelative(portrait.outputBase)+"-"+width+"."+format;
    const bytes=await fs.readFile(path.join(cwd,output));
    records.push({path:output,bytes:bytes.length,sha256:digest(bytes)});
  }
  return {elapsedMs,records};
}
try {
  const serial=await trial(1);
  const parallel=await trial(2);
  assert.deepEqual(parallel.records,serial.records,"Actual approved derivative bytes differ");
  console.log(JSON.stringify({leadershipActualBenchmark:true,derivatives:serial.records.length,serialMs:serial.elapsedMs,parallelMs:parallel.elapsedMs,exactParity:true,order:"serial then parallel"}));
} finally {
  await fs.rm(temporary,{recursive:true,force:true});
}
