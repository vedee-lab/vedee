// The core version must go up whenever the renderer changes: it is how a frozen video's render fingerprint
// (project.lock.json) notices that the picture would come out differently. See core/pipeline/stamp.mjs.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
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

test("the package version is the core version", () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  const version = fs.readFileSync(path.join(root, "core/VERSION"), "utf8").trim();
  assert.equal(pkg.version, version, "package.json version and core/VERSION must be the same");
});
