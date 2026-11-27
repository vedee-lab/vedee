// The core version must go up whenever the renderer changes: it is how a frozen video's render fingerprint
// (project.lock.json) notices that the picture would come out differently. See core/pipeline/stamp.mjs.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { compareVersions, judgeStamp, nextStamp, renderStillCurrent, stampProblem } from "../pipeline/stamp.mjs";

test("the core version names the current renderer", () => {
  assert.equal(stampProblem(), null);
});

test("a renderer change without a new version is caught", () => {
  const stamp = { version: "0.2.12", fingerprint: "aaaa", picture: "0.2.12" };
  assert.equal(judgeStamp(stamp, "0.2.12", "aaaa"), null);
  assert.match(judgeStamp(stamp, "0.2.12", "bbbb"), /raise core\/VERSION/);
  assert.match(judgeStamp(stamp, "0.2.13", "bbbb"), /out of date/);
  assert.match(judgeStamp(stamp, "0.2.13", "aaaa"), /out of date/);
  assert.match(judgeStamp(null, "0.2.12", "aaaa"), /missing/);
  assert.match(judgeStamp({ version: "0.2.12", fingerprint: "aaaa" }, "0.2.12", "aaaa"), /picture/);
  assert.match(judgeStamp({ version: "0.2.12", fingerprint: "aaaa", picture: "0.2.13" }, "0.2.12", "aaaa"), /picture/);
});

test("versions compare by number, not as text", () => {
  assert.ok(compareVersions("0.2.9", "0.2.10") < 0);
  assert.ok(compareVersions("0.10.0", "0.9.9") > 0);
  assert.equal(compareVersions("0.2.16", "0.2.16"), 0);
});

test("the picture version moves only when videos would come out differently", () => {
  const stamp = { version: "0.2.16", fingerprint: "aaaa", picture: "0.2.16" };
  assert.deepEqual(nextStamp(stamp, "0.2.17", "aaaa"), { version: "0.2.17", fingerprint: "aaaa", picture: "0.2.16" });
  assert.equal(nextStamp(stamp, "0.2.17", "bbbb").picture, "0.2.17");
  assert.equal(nextStamp(stamp, "0.2.17", "aaaa", true).picture, "0.2.17");
  assert.equal(nextStamp({ version: "0.2.16", fingerprint: "aaaa" }, "0.2.17", "aaaa").picture, "0.2.17");
});

test("a render recorded under an older core is current unless a later version changed the picture", () => {
  const stamp = { version: "0.2.18", fingerprint: "aaaa", picture: "0.2.16" };
  assert.ok(renderStillCurrent("0.2.17", stamp));
  assert.ok(renderStillCurrent("0.2.16", stamp));
  assert.ok(!renderStillCurrent("0.2.15", stamp));
  assert.ok(!renderStillCurrent(undefined, stamp));
  assert.ok(!renderStillCurrent("0.2.17", { version: "0.2.18", fingerprint: "aaaa" }));
});

test("the package version is the core version", () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  const version = fs.readFileSync(path.join(root, "core/VERSION"), "utf8").trim();
  assert.equal(pkg.version, version, "package.json version and core/VERSION must be the same");
});
