// The core version must go up whenever the renderer changes: it is how a frozen video's render fingerprint
// (project.lock.json) notices that the picture would come out differently. See core/pipeline/stamp.mjs.
import assert from "node:assert/strict";
import { test } from "node:test";
import { judgeStamp, stampProblem } from "../pipeline/stamp.mjs";

test("the core version names the current renderer", () => {
  assert.equal(stampProblem(), null);
});

test("a renderer change without a new version is caught", () => {
  const stamp = { version: "0.2.12", fingerprint: "aaaa" };
  assert.equal(judgeStamp(stamp, "0.2.12", "aaaa"), null);
  assert.match(judgeStamp(stamp, "0.2.12", "bbbb"), /raise core\/VERSION/);
  assert.match(judgeStamp(stamp, "0.2.13", "bbbb"), /out of date/);
  assert.match(judgeStamp(stamp, "0.2.13", "aaaa"), /out of date/);
  assert.match(judgeStamp(null, "0.2.12", "aaaa"), /missing/);
});
