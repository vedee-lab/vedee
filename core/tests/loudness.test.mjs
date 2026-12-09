// Q8: the final mix never peaks above the ceiling (core/pipeline/loudness.mjs). The limiter itself runs in
// `npm run test:e2e`, where ffmpeg is installed: the video it renders must peak under the ceiling, and a dense mix the
// encoder pushes back over the ceiling must come out under it.
import assert from "node:assert/strict";
import { test } from "node:test";
import { gainToTarget, LIMITER_TRIES, limiterArgs, limitToCeiling, MAX_GAIN_DB, needsLimiter, PEAK_CEILING_DB, TARGET_LUFS } from "../pipeline/loudness.mjs";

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

// Law L-007: every video is brought to about -14 LUFS, whatever mix it came out of the renderer with.
test("the target is -14 LUFS and a video within a dB of it is left alone", () => {
  assert.equal(TARGET_LUFS, -14);
  assert.equal(gainToTarget(-14), 0);
  assert.equal(gainToTarget(-14.9), 0);
  assert.equal(gainToTarget(-13.2), 0);
  assert.equal(gainToTarget(null), 0, "nothing measured, nothing to do");
});

test("a quiet video is raised and a loud one lowered, by what is missing", () => {
  assert.equal(gainToTarget(-20), 6);
  assert.equal(gainToTarget(-17.3), 3.3);
  assert.equal(gainToTarget(-9), -5);
});

test("the gain never passes 12 dB either way", () => {
  assert.equal(MAX_GAIN_DB, 12);
  assert.equal(gainToTarget(-40), 12);
  assert.equal(gainToTarget(5), -12);
});

test("the limiter pass applies the gain first, and not at all when there is none", () => {
  const af = (args) => args[args.indexOf("-af") + 1];
  assert.match(af(limiterArgs("in.mp4", "out.mp4", -1.5, 6)), /^volume=6dB,alimiter=/);
  assert.match(af(limiterArgs("in.mp4", "out.mp4", -1.5, -3.5)), /^volume=-3.5dB,alimiter=/);
  assert.match(af(limiterArgs("in.mp4", "out.mp4")), /^alimiter=/);
});
