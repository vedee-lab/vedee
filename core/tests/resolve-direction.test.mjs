/* global process */
// N1: a reworded (approved) script made 5-direction.json "out of date", and `vedee run` redid direction, storyboard
// and art from scratch, throwing away hand mends (cà phê trứng, 28/11/2026). `vedee resolve <project> direction`
// keeps the direction when its checks still pass against the new words.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const FIX = path.join(ROOT, "core/pipeline/test-fixtures");
const fixture = (n) => JSON.parse(fs.readFileSync(path.join(FIX, `${n}.json`), "utf8"));
const read = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const write = (p, v) => fs.writeFileSync(p, JSON.stringify(v, null, 2));

/** A project whose script, direction and storyboard are done and recorded in the lock. */
const doneProject = () => {
  const ws = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "vedee-resolve-dir-")), "ws");
  const env = { ...process.env, VEDEE_WORKSPACE: ws, VEDEE_LLM: "host" };
  delete env.VEDEE_LLM_FIXTURES;
  delete env.VEDEE_LOCK_TOKEN;
  const vedee = (...args) => {
    const r = spawnSync(process.execPath, [path.join(ROOT, "core/cli/vedee.mjs"), ...args], { cwd: ROOT, encoding: "utf8", env });
    return { ok: r.status === 0, out: `${r.stdout}${r.stderr}` };
  };
  assert.ok(vedee("init", ws, "--channel", "test-channel", "--name", "Kênh thử").ok);
  assert.ok(vedee("new", "thử nghiệm").ok);
  const id = fs.readdirSync(path.join(ws, "projects"))[0];
  const dir = path.join(ws, "projects", id);
  for (const [file, name] of [["1-brief.json", "brief"], ["2-angles.json", "angle"], ["3-research.json", "research"], ["3-verification.json", "verification"], ["4-script.json", "script"], ["5-direction.json", "direction"]]) fs.copyFileSync(path.join(FIX, `${name}.json`), path.join(dir, file));
  const draft = fixture("storyboard");
  write(path.join(dir, "6-storyboard.json"), { scenes: draft.scenes.map((s) => ({ id: s.id, type: s.type, beats: s.beats, props: JSON.parse(s.propsJson) })) });
  write(path.join(dir, "6-art-brief.json"), { art: draft.newArt });
  const pj = read(path.join(dir, "project.json"));
  for (const p of ["brief", "angle", "research", "verify", "script", "direction", "storyboard"]) pj.phases[p] = { status: "done" };
  pj.decisions = { ...(pj.decisions ?? {}), angle: "a1" };
  write(path.join(dir, "project.json"), pj);
  assert.ok(vedee("lock", id).ok);
  return { vedee, id, dir };
};
const reword = (dir) => {
  const script = read(path.join(dir, "4-script.json"));
  script.chapters[0].beats[0].text += " Thêm một chữ.";
  write(path.join(dir, "4-script.json"), script);
};
const phaseStatus = (dir, p) => read(path.join(dir, "project.json")).phases[p].status;

test("a reworded beat makes `vedee run` redo the direction, and the message names `vedee resolve <id> direction`", () => {
  const { vedee, id, dir } = doneProject();
  reword(dir);
  const r = vedee("run", id);
  assert.match(r.out, /direction is out of date \(4-script\.json changed\)/);
  assert.match(r.out, new RegExp(`vedee resolve ${id} direction`));
});

test("`vedee resolve <id> direction` keeps the direction and the storyboard: run redoes neither", () => {
  const { vedee, id, dir } = doneProject();
  reword(dir);
  const directionBefore = fs.readFileSync(path.join(dir, "5-direction.json"), "utf8");
  const r = vedee("resolve", id, "direction");
  assert.ok(r.ok, r.out);
  const run = vedee("run", id);
  assert.doesNotMatch(run.out, /direction is out of date/);
  assert.doesNotMatch(run.out, /storyboard is out of date/);
  assert.equal(fs.readFileSync(path.join(dir, "5-direction.json"), "utf8"), directionBefore);
  assert.equal(phaseStatus(dir, "direction"), "done");
  assert.equal(phaseStatus(dir, "storyboard"), "done");
});

test("a direction that no longer fits is refused and left as it was", () => {
  const { vedee, id, dir } = doneProject();
  reword(dir);
  const direction = read(path.join(dir, "5-direction.json"));
  delete direction.palette;
  write(path.join(dir, "5-direction.json"), direction);
  const before = fs.readFileSync(path.join(dir, "project.lock.json"), "utf8");
  const r = vedee("resolve", id, "direction");
  assert.ok(!r.ok);
  assert.equal(fs.readFileSync(path.join(dir, "project.lock.json"), "utf8"), before, "the lock is untouched");
});
