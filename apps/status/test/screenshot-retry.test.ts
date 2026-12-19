import assert from "node:assert/strict";
import test from "node:test";
import { captureStatusScreenshot } from "./screenshot-retry";

const interrupted = () => new Error("page.screenshot: Protocol error (Page.captureScreenshot): Unable to capture screenshot");

test("recovers after the observed Chromium capture failure", async () => {
  let attempts = 0;
  const delays: number[] = [];
  await captureStatusScreenshot(async () => {
    attempts += 1;
    if (attempts < 3) throw interrupted();
  }, async (milliseconds) => { delays.push(milliseconds); });
  assert.equal(attempts, 3);
  assert.deepEqual(delays, [400, 800]);
});

test("stops after three failed captures and still rejects the evidence", async () => {
  const failure = interrupted();
  let attempts = 0;
  await assert.rejects(captureStatusScreenshot(async () => {
    attempts += 1;
    throw failure;
  }, async () => {}), (error) => error === failure);
  assert.equal(attempts, 3);
});

test("unrelated browser errors fail immediately", async () => {
  const failure = new Error("page.screenshot: Target page has been closed");
  let attempts = 0;
  await assert.rejects(captureStatusScreenshot(async () => {
    attempts += 1;
    throw failure;
  }, async () => { assert.fail("Unexpected retry"); }), (error) => error === failure);
  assert.equal(attempts, 1);
});
