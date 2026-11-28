// Q8: the final mix never peaks above the ceiling (core/pipeline/loudness.mjs). The limiter itself runs in
// `npm run test:e2e`, where ffmpeg is installed: the video it renders must peak under the ceiling.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { LIMITER_TRIES, limiterArgs, limitToCeiling, mixLevels, needsLimiter, PEAK_CEILING_DB } from "../pipeline/loudness.mjs";

test("the limiter runs only for a peak above the ceiling", () => {
  assert.equal(PEAK_CEILING_DB, -1);
  assert.ok(needsLimiter(-0.1), "bánh mì's −0.1 dBFS");
  assert.ok(!needsLimiter(-1));
  assert.ok(!needsLimiter(-6));
  assert.ok(!needsLimiter(null), "no sound measured, nothing to limit");
});

test("the limiter copies the picture and limits the sound a little under the ceiling", () => {
  const args = limiterArgs("in.mp4", "out.mp4");
  assert.deepEqual(args.slice(args.indexOf("-c:v"), args.indexOf("-c:v") + 2), ["-c:v", "copy"]);
  const limit = Number(args[args.indexOf("-af") + 1].match(/limit=([\d.]+)/)[1]);
  assert.ok(limit < 10 ** (PEAK_CEILING_DB / 20) && limit > 10 ** ((PEAK_CEILING_DB - 1) / 20), `limit ${limit}`);
  assert.equal(args.at(-1), "out.mp4");
});

// The encoder after the limiter raises the peak again by an amount the limiter cannot know (a test video came out at
// −0.9 dBFS once, 28/11/2026): the encoded result is measured, and the limiter aims lower until it is under.
test("the limiter aims lower until the encoded sound is under the ceiling", () => {
  // A fake encoder that adds 0.6 dB to whatever the limiter lets through.
  const runs = [];
  const r = limitToCeiling({ input: "in", output: "out", limit: (i, o, db) => (runs.push(db), null), measure: () => runs.at(-1) + 0.6 });
  assert.equal(runs[0], PEAK_CEILING_DB - 0.5, "the first try is the limiter as it always was");
  assert.equal(r.tries, 2);
  assert.ok(r.peak <= PEAK_CEILING_DB, `peak ${r.peak}`);
  // Under the ceiling at once: one run, nothing else changes.
  assert.equal(limitToCeiling({ input: "in", output: "out", limit: () => null, measure: () => -1.4 }).tries, 1);
  // A limiter that cannot get under the ceiling fails the render instead of passing a peak over it.
  assert.match(limitToCeiling({ input: "in", output: "out", limit: () => null, measure: () => -0.5 }).problem, new RegExp(`after ${LIMITER_TRIES} tries`));
  assert.match(limitToCeiling({ input: "in", output: "out", limit: () => "boom", measure: () => -2 }).problem, /limiter failed: boom/);
});

const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;

// Runs where ffmpeg is installed (the e2e machine, a workspace's machine); the CI check machines may not have it.
test("a dense mix the encoder pushes back over the ceiling comes out under it", { skip: !hasFfmpeg && "ffmpeg is not installed here" }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-limiter-"));
  const input = path.join(dir, "in.mp4");
  const output = path.join(dir, "out.mp4");
  // A voice-like tone with a bright overtone: limited to −1.5 dBFS, AAC brings it back to about +0.6 dBFS.
  const tone = "aevalsrc='0.9*sin(2*PI*150*t+3*sin(2*PI*5*t))*(0.5+0.5*sin(2*PI*3*t))+0.3*sin(2*PI*2900*t)':d=4:s=48000";
  const made = spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=black:s=64x64:r=30:d=4", "-f", "lavfi", "-i", tone, "-c:v", "libx264", "-c:a", "aac", "-b:a", "192k", "-shortest", input]);
  assert.equal(made.status, 0, String(made.stderr));
  assert.ok(needsLimiter(mixLevels(input).peak));
  // The limiter as it was, run once: over the ceiling.
  spawnSync("ffmpeg", limiterArgs(input, output));
  assert.ok(mixLevels(output).peak > PEAK_CEILING_DB, `one pass of the limiter left ${mixLevels(output).peak} dBFS`);
  const r = limitToCeiling({ input, output, limit: (i, o, db) => (spawnSync("ffmpeg", limiterArgs(i, o, db)).status === 0 ? null : "ffmpeg"), measure: (f) => mixLevels(f).peak });
  assert.ok(!r.problem, r.problem);
  assert.ok(mixLevels(output).peak <= PEAK_CEILING_DB, `peak ${mixLevels(output).peak}`);
  fs.rmSync(dir, { recursive: true, force: true });
});
