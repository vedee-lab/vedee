// The director never reads the numbers of an earlier cut: work/metrics.json names the render it was measured from. node --test.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { shaFile } from "../cli/context.mjs";
import { dropStaleMetrics, metricsInputs } from "../cli/metrics-inputs.mjs";
import { metricsNote } from "../pipeline/phases.mjs";

const project = () => {
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "vedee-mi-")), "2026-11-thu");
  fs.mkdirSync(path.join(dir, "out"), { recursive: true });
  fs.mkdirSync(path.join(dir, "work"));
  fs.writeFileSync(path.join(dir, "out", "2026-11-thu.mp4"), "render one");
  fs.writeFileSync(path.join(dir, "timeline.json"), "{}");
  return dir;
};
const measure = (dir) =>
  fs.writeFileSync(path.join(dir, "work", "metrics.json"), JSON.stringify({ inputs: metricsInputs(dir), seconds: 61.2, scenes: 14, events: 40, eventsPerMinute: 39.2, longestQuiet: { seconds: 6.1, after: "c05-s1" }, sceneTypes: {} }));

test("metrics.json's video fingerprint is the one review.inputs.video holds (the render's)", () => {
  const dir = project();
  assert.equal(metricsInputs(dir).video, shaFile(path.join(dir, "out", "2026-11-thu.mp4")));
});

test("measured from this render: kept, and told to the director", () => {
  const dir = project();
  measure(dir);
  assert.equal(dropStaleMetrics(dir), false);
  assert.match(metricsNote(dir), /longest stretch with nothing new on screen is 6\.1 s/);
});

test("measured from an older render: removed, and the director is told nothing", () => {
  const dir = project();
  measure(dir);
  fs.writeFileSync(path.join(dir, "out", "2026-11-thu.mp4"), "render two");
  assert.equal(dropStaleMetrics(dir), true);
  assert.equal(fs.existsSync(path.join(dir, "work", "metrics.json")), false);
  assert.equal(metricsNote(dir), "");
});

test("a metrics.json that does not say what it was measured from is removed", () => {
  const dir = project();
  fs.writeFileSync(path.join(dir, "work", "metrics.json"), JSON.stringify({ seconds: 61.2 }));
  assert.equal(dropStaleMetrics(dir), true);
  assert.equal(dropStaleMetrics(dir), false, "nothing left to remove");
});
