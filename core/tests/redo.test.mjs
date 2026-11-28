// `vedee redo` resets a phase and what depends on it, not the parallel lines beside it. node --test.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { test } from "node:test";

const workspace = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-redo-"));
process.env.VEDEE_WORKSPACE = workspace;
const { PHASES } = await import("../cli/context.mjs");
const { phasesToReset, resetFrom, readLock, saveLock } = await import("../cli/lock.mjs");

test("phasesToReset: the phase, its own line, and what converges after the lines", () => {
  assert.deepEqual(phasesToReset("storyboard"), ["storyboard", "art", "render", "review"]);
  assert.deepEqual(phasesToReset("art"), ["art", "render", "review"]);
  assert.deepEqual(phasesToReset("sound"), ["sound", "render", "review"]);
  assert.deepEqual(phasesToReset("voice"), ["voice", "render", "review"]);
  assert.deepEqual(phasesToReset("direction"), PHASES.slice(PHASES.indexOf("direction")));
  assert.deepEqual(phasesToReset("script"), PHASES.slice(PHASES.indexOf("script")));
  assert.deepEqual(phasesToReset("render"), ["render", "review"]);
});

test("redo storyboard leaves sound and voice done, with their lock entries; the video gate goes", () => {
  const dir = path.join(workspace, "projects", "2026-11-thu");
  fs.mkdirSync(dir, { recursive: true });
  const phases = Object.fromEntries(PHASES.map((p) => [p, { status: "done" }]));
  fs.writeFileSync(path.join(dir, "project.json"), JSON.stringify({ phases }));
  saveLock(dir, { phases: Object.fromEntries(PHASES.map((p) => [p, { inputs: {}, output: "x" }])), approvals: { angle: {}, script: {}, video: {} }, art: {} });
  fs.mkdirSync(path.join(dir, "work"), { recursive: true });
  for (const f of ["art-returns.json", "art-open.json", "image-requests.json"]) fs.writeFileSync(path.join(dir, "work", f), "{}");
  resetFrom("2026-11-thu", "storyboard");
  for (const f of ["art-returns.json", "art-open.json", "image-requests.json"]) assert.equal(fs.existsSync(path.join(dir, "work", f)), false, `${f} is cleared when art is redone`);
  const after = JSON.parse(fs.readFileSync(path.join(dir, "project.json"), "utf8")).phases;
  const lock = readLock(dir);
  for (const p of ["storyboard", "art", "render", "review"]) {
    assert.equal(after[p].status, "pending", p);
    assert.equal(lock.phases[p], undefined, p);
  }
  for (const p of ["sound", "voice", "direction"]) {
    assert.equal(after[p].status, "done", p);
    assert.ok(lock.phases[p], p);
  }
  assert.equal(lock.approvals.video, undefined);
  assert.ok(lock.approvals.script);
});
