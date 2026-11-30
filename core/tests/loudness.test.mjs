// Q8: the final mix never peaks above the ceiling (core/pipeline/loudness.mjs). The limiter itself runs in
// `npm run test:e2e`, where ffmpeg is installed: the video it renders must peak under the ceiling, and a dense mix the
// encoder pushes back over the ceiling must come out under it.
import assert from "node:assert/strict";
import { test } from "node:test";
import { LIMITER_TRIES, limiterArgs, limitToCeiling, needsLimiter, PEAK_CEILING_DB } from "../pipeline/loudness.mjs";

test("the limiter runs only for a peak above the ceiling", () => {
  assert.equal(PEAK_CEILING_DB, -1);
  assert.ok(needsLimiter(-0.1), "a real mix's −0.1 dBFS");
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
