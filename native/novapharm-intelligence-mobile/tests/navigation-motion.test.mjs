import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const pane = readFileSync(new URL("../DestinationPane.tsx", import.meta.url), "utf8");
const app = readFileSync(new URL("../App.tsx", import.meta.url), "utf8");

test("the offline navigation pane observes motion preferences and cancels obsolete transitions", () => {
  assert.match(app, /<DestinationPane destination=\{destination\}>/);
  assert.match(pane, /useState\(true\)/);
  assert.match(pane, /AccessibilityInfo\.isReduceMotionEnabled\(\)/);
  assert.match(pane, /AccessibilityInfo\.addEventListener\("reduceMotionChanged"/);
  assert.match(pane, /if \(!changed \|\| reduceMotion\) \{\s*offset\.setValue\(0\)/);
  assert.match(pane, /subscription\.remove\(\)/);
  assert.match(pane, /transition\.stop\(\)/);
  assert.match(pane, /useNativeDriver: true, isInteraction: false/);
  assert.doesNotMatch(pane, /fetch\(|XMLHttpRequest|WebView|AsyncStorage|SecureStore|model\.predict|MLModel\.prediction/);
});

test("navigation, not searching or typing, resets the destination scroll position", () => {
  assert.match(app, /const destination = selectedWorkspace\?\.slug \?\? screen;/);
  assert.match(app, /<ScrollView key=\{destination\}/);
  assert.doesNotMatch(pane, /opacity|pointerEvents|setTimeout|setInterval/);
});
