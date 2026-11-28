/* global process */
// R2: the names a project's entry file is built from cannot climb out of their folder or break the generated code.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { entryNameProblems } from "../pipeline/paths.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

test("kebab-case ids and image files pass", () => {
  assert.deepEqual(entryNameProblems({ id: "2026-11-ca-phe-trung", channel: "vedee", images: ["hu-tieu-my-tho.png", "a1.jpg", "b.webp"] }), []);
});

test("an id or file that leaves its folder, breaks a string or is not kebab-case fails", () => {
  for (const id of ["../outside", 'a"; import x from "y', "Phở", "a/b", "a..b", ""]) assert.equal(entryNameProblems({ id, channel: "vedee" }).length, 1, id);
  for (const channel of ["../channels/other", "Kênh", "a b"]) assert.equal(entryNameProblems({ id: "a", channel }).length, 1, channel);
  for (const f of ["../x.png", 'a".png', "a.svg", "A.png"]) assert.equal(entryNameProblems({ id: "a", channel: "b", images: [f] }).length, 1, f);
});

test("the command refuses a project id that is not kebab-case before touching any path", () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-names-"));
  fs.mkdirSync(path.join(ws, "projects"), { recursive: true });
  const r = spawnSync(process.execPath, [path.join(ROOT, "core/cli/vedee.mjs"), "check", "../outside"], { env: { ...process.env, VEDEE_WORKSPACE: ws }, encoding: "utf8" });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /a project id is kebab-case/);
});
