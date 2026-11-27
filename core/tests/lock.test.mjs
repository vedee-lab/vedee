/* global process */
// `vedee lock` (core/cli/vedee.mjs) on a machine without the rendered video: the video is not kept in git, so a
// workspace upgraded elsewhere must be able to keep an approved video as it is, without recording it as missing.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const write = (p, v) => fs.writeFileSync(p, JSON.stringify(v, null, 2));

/** A workspace with one project whose render and review are done, locked with its video present. */
const lockedProject = () => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-lock-"));
  const vedee = (...args) => {
    const r = spawnSync(process.execPath, [path.join(ROOT, "core/cli/vedee.mjs"), ...args], { cwd: ROOT, env: { ...process.env, VEDEE_WORKSPACE: ws }, encoding: "utf8" });
    return { ok: r.status === 0, out: `${r.stdout}${r.stderr}` };
  };
  assert.ok(vedee("init", ws).ok);
  assert.ok(vedee("new", "thử khoá").ok);
  const id = fs.readdirSync(path.join(ws, "projects"))[0];
  const dir = path.join(ws, "projects", id);
  const project = read(path.join(dir, "project.json"));
  for (const p of ["render", "review"]) project.phases[p].status = "done";
  write(path.join(dir, "project.json"), project);
  fs.writeFileSync(path.join(dir, "out", `${id}.mp4`), "the approved video");
  const r = vedee("lock", id);
  assert.ok(r.ok, r.out);
  return { vedee, id, dir, lockFile: path.join(dir, "project.lock.json") };
};

test("without the video, lock keeps the approved video's fingerprint and records the new core", () => {
  const { vedee, id, dir, lockFile } = lockedProject();
  const before = read(lockFile);
  assert.notEqual(before.phases.review.inputs.video, "missing");
  // As if rendered under an older core.
  before.phases.render.inputs.core = "0.1.0";
  write(lockFile, before);
  fs.rmSync(path.join(dir, "out", `${id}.mp4`));
  const r = vedee("lock", id);
  assert.ok(r.ok, r.out);
  assert.match(r.out, /not on this machine/);
  const after = read(lockFile);
  assert.deepEqual(after.phases.review, before.phases.review);
  assert.equal(after.phases.render.output, before.phases.render.output);
  assert.equal(after.phases.render.inputs.core, fs.readFileSync(path.join(ROOT, "core/VERSION"), "utf8").trim());
});

test("without the video, lock refuses when more than the core changed since the render", () => {
  const { vedee, id, dir, lockFile } = lockedProject();
  const before = fs.readFileSync(lockFile, "utf8");
  fs.rmSync(path.join(dir, "out", `${id}.mp4`));
  fs.appendFileSync(path.join(dir, "index.tsx"), "\n// changed after the render\n");
  const r = vedee("lock", id);
  assert.ok(!r.ok);
  assert.match(r.out, /project code changed since the render/);
  assert.equal(fs.readFileSync(lockFile, "utf8"), before);
});

test("with the video, lock records it as it is", () => {
  const { vedee, id, dir, lockFile } = lockedProject();
  fs.writeFileSync(path.join(dir, "out", `${id}.mp4`), "a re-rendered video");
  const before = read(lockFile);
  assert.ok(vedee("lock", id).ok);
  assert.notEqual(read(lockFile).phases.review.inputs.video, before.phases.review.inputs.video);
});
