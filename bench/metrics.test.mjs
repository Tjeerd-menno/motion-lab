import { test } from "node:test";
import assert from "node:assert/strict";
import { distribution, percentile, trialMetrics } from "./metrics.mjs";

const fixture = () => ({
  launchAt: 1000,
  ready: { atUnixMs: 1350, data: { title: "React", galleryCount: 16 } },
  memory: { runtimeVersion: "1.2.3.4", processes: [
    { kind: "host", privateBytes: 16 * 2 ** 20 },
    { kind: "webview2", privateBytes: 64 * 2 ** 20 },
    { kind: "webview2", privateBytes: 48 * 2 ** 20 }
  ] },
  complete: { data: { finalSeed: 3, updateFrames: [
    Array(40).fill(17), [...Array(39).fill(17), 90]
  ] } },
  expectedUpdates: 2,
  expectedTitle: "React"
});

test("nearest-rank percentile and median/spread", () => {
  assert.equal(percentile([3, 5, 2, 4], 0.95), 5);
  assert.deepEqual(distribution([4, 1, 2, 3]), { min: 1, median: 2.5, max: 4 });
  assert.throws(() => distribution([]));
});
test("launch, total process private memory and animation metrics", () => {
  assert.deepEqual(trialMetrics(fixture()), {
    startupMs: 350, idlePrivateMiB: 128, frameIntervalP95Ms: 17,
    frameIntervalMaxMs: 90, frameSamples: 80
  });
});
test("reject a missing WebView2 group or missing chart", () => {
  const missingWebView = fixture();
  missingWebView.memory.processes = missingWebView.memory.processes.slice(0, 1);
  assert.throws(() => trialMetrics(missingWebView), /WebView2/);
  const missingChart = fixture();
  missingChart.ready.data.galleryCount--;
  assert.throws(() => trialMetrics(missingChart), /16 gallery/);
});
test("reject a truncated workload", () => {
  const trial = fixture();
  trial.complete.data.updateFrames[0].splice(10);
  assert.throws(() => trialMetrics(trial), /Incomplete animation/);
});

test("reject the other frontend bundled under a variant's name", () => {
  const trial = fixture();
  trial.ready.data.title = "Effect UI";
  assert.throws(() => trialMetrics(trial), /wrong frontend/);
});
