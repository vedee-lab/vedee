// Q8: the final mix never peaks above the ceiling (core/pipeline/loudness.mjs). The limiter itself runs in
// `npm run test:e2e`, where ffmpeg is installed: the video it renders must peak under the ceiling.
import assert from "node:assert/strict";
import { test } from "node:test";
import { limiterArgs, needsLimiter, PEAK_CEILING_DB } from "../pipeline/loudness.mjs";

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
