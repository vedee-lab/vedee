// An empty folder fingerprints like a missing one (git keeps no empty folder), and locks written the old way still hold. node --test.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { test } from "node:test";

const workspace = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-dirhash-"));
fs.cpSync(path.join(import.meta.dirname, "..", "workspace", "template"), workspace, { recursive: true });
process.env.VEDEE_WORKSPACE = workspace;
const { dirHash, inputsOf, saveLock, staleInputs } = await import("../cli/lock.mjs");
const { shaFile, shaOf } = await import("../cli/context.mjs");

const id = "2026-11-thu";
const dir = path.join(workspace, "projects", id);
fs.mkdirSync(path.join(dir, "scenes"), { recursive: true });
fs.writeFileSync(path.join(dir, "index.tsx"), "export {};\n");
fs.writeFileSync(path.join(dir, "project.json"), JSON.stringify({ channel: "example", keyword: "thử", phases: {}, decisions: {} }));
const lockWith = (inputs) => saveLock(dir, { phases: { render: { inputs, output: "x" } }, approvals: {}, art: {} });

test("a folder with nothing of the kind in it hashes like a missing one", () => {
  const empty = path.join(workspace, "empty");
  fs.mkdirSync(empty);
  assert.equal(dirHash(empty, [".tsx"]), "missing");
  assert.equal(dirHash(path.join(workspace, "nowhere"), [".tsx"]), "missing");
  fs.writeFileSync(path.join(empty, "notes.txt"), "x");
  assert.equal(dirHash(empty, [".tsx"]), "missing", "files of another kind do not count");
  fs.writeFileSync(path.join(empty, "a.tsx"), "x");
  assert.notEqual(dirHash(empty, [".tsx"]), "missing");
});

test("a lock written the old way, with an empty scenes/ folder, still holds, with the folder and without it", () => {
  // What `project code` was before: scenes/ exists and is empty (the empty list), art/ is not there ("missing").
  const old = shaOf([shaFile(path.join(dir, "index.tsx")), "missing", shaOf([])]);
  lockWith({ ...inputsOf(id, "render"), "project code": old });
  assert.notEqual(old, inputsOf(id, "render")["project code"], "the two ways differ here");
  assert.deepEqual(staleInputs(id, "render"), []);
  fs.rmSync(path.join(dir, "scenes"), { recursive: true });
  assert.deepEqual(staleInputs(id, "render"), [], "the same lock holds where git dropped the empty folder");
  fs.mkdirSync(path.join(dir, "scenes"));
  fs.writeFileSync(path.join(dir, "scenes", "a.tsx"), "export {};\n");
  assert.deepEqual(staleInputs(id, "render"), ["project code"], "a real change still shows");
  fs.rmSync(path.join(dir, "scenes"), { recursive: true });
});

test("a lock written the new way holds with or without the empty folder, and a real change still shows", () => {
  lockWith(inputsOf(id, "render"));
  assert.deepEqual(staleInputs(id, "render"), []);
  fs.mkdirSync(path.join(dir, "scenes"));
  assert.deepEqual(staleInputs(id, "render"), []);
  fs.writeFileSync(path.join(dir, "scenes", "tableau.tsx"), "export {};\n");
  assert.deepEqual(staleInputs(id, "render"), ["project code"]);
});
