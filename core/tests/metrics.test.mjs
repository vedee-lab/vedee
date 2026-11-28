// Q+3: how much the picture changes (core/pipeline/metrics.mjs).
import assert from "node:assert/strict";
import { test } from "node:test";
import { visualMetrics } from "../pipeline/metrics.mjs";

test("events are scene starts and the starts of what appears or moves; the longest quiet stretch is between two of them", () => {
  const layout = { scenes: [{ id: "a", spans: [{ start: 0, end: 12, motion: false }, { start: 30, end: 42, motion: false }] }, { id: "b", spans: [{ start: 10, end: 60, motion: true }, { start: 200, end: 210, motion: false }] }] };
  const times = [{ id: "a", type: "spot", from: 0, duration: 90 }, { id: "b", type: "journey", from: 90, duration: 150 }];
  const m = visualMetrics(layout, times, 30);
  // Events at 0 (a), 30 (a), 90 (b), 100 (b); b's span at 200 starts after b ends (its exit): not counted. End: 240.
  assert.equal(m.events, 4);
  assert.deepEqual(m.longestQuiet, { seconds: 4.7, after: "b" });
  assert.equal(m.seconds, 8);
  assert.equal(m.motions, 1);
  assert.deepEqual(m.sceneTypes, { spot: { count: 1, share: 50 }, journey: { count: 1, share: 50 } });
});

test("a scene with nothing measured still counts its cut", () => {
  const m = visualMetrics({ scenes: [] }, [{ id: "a", type: "spot", from: 0, duration: 60 }, { id: "b", type: "stamp", from: 60, duration: 60 }], 30);
  assert.equal(m.events, 2);
  assert.deepEqual(m.longestQuiet, { seconds: 2, after: "a" });
});
