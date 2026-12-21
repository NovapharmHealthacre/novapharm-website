import assert from "node:assert/strict";
import test from "node:test";
import {contactFiles, pages, plan, portraitPaths, repository, scopedDeploymentSha, validatePlan, validatePortraitAssets, verifyLiveBaseline, workflow} from "./lib/scoped-leadership-pages.mjs";

test("the reviewed capture covers the whole recorded inventory and keeps Contact out of the delta", () => {
  const config = plan();
  assert.equal(validatePlan(config).size, 1814);
  assert.ok(contactFiles.every(path => !pages.includes(path)));
  assert.throws(() => validatePlan({...config, files:config.files.slice(1)}));
  const bad = [...config.files];
  bad[0] = ["../contact/index.html", 0, "0".repeat(64)];
  assert.throws(() => validatePlan({...config, files:bad}));
});

test("the portrait is confined to the reviewed responsive image variants", () => {
  const config = plan();
  const baseline = validatePlan(config);
  assert.equal(validatePortraitAssets(config, baseline).size, 9);
  assert.throws(() => validatePortraitAssets({...config, portraitAssets:config.portraitAssets.slice(1)}, baseline));
  const bad = structuredClone(config.portraitAssets);
  bad[0][0] = "assets/media/leadership/unreviewed-480.avif";
  assert.throws(() => validatePortraitAssets({...config, portraitAssets:bad}, baseline));
  baseline.set(portraitPaths[0], {});
  assert.throws(() => validatePortraitAssets(config, baseline));
});

test("scoped verification applies only to a successful run of the trusted owner workflow", () => {
  const owner = {login:plan().owner};
  const sha = "a".repeat(40);
  const deployment = {environment:"github-pages", sha};
  const status = {state:"success", log_url:`https://github.com/${repository}/actions/runs/1234/job/5678`};
  const proof = {path:workflow, repository:{full_name:repository}, head_repository:{full_name:repository},
    event:"workflow_dispatch", head_branch:"main", head_sha:sha, actor:owner, triggering_actor:owner};
  const load = endpoint => { assert.equal(endpoint, "actions/runs/1234"); return proof; };
  assert.equal(scopedDeploymentSha(deployment, status, load), sha);
  assert.equal(scopedDeploymentSha(deployment, {...status, state:"in_progress"}, load), null);
  assert.equal(scopedDeploymentSha(deployment, status, () => ({...proof, path:".github/workflows/publish-aws-contact-production.yml"})), null);
  assert.equal(scopedDeploymentSha(deployment, {...status, log_url:"https://example.com/actions/runs/1234"}, load), null);
  assert.throws(() => scopedDeploymentSha(deployment, {...status, log_url:""}, load, true));
  for (const malformed of [{...proof, event:"push"}, {...proof, head_sha:"b".repeat(40)},
    {...proof, head_repository:{full_name:"someone-else/fork"}}, {...proof, actor:{login:"someone-else"}}]) {
    assert.throws(() => scopedDeploymentSha(deployment, status, () => malformed));
  }
});

test("scope verification rejects changed public bytes or unreviewed paths", async () => {
  const files = validatePlan(plan());
  await assert.rejects(verifyLiveBaseline(files, ["contact/index.html"], async (_path, size) => Buffer.alloc(size)));
  await assert.rejects(verifyLiveBaseline(files, ["private/index.html"], async () => assert.fail("unreviewed path was requested")));
});
