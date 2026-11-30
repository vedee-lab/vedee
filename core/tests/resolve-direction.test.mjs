/* global process */
// N1: a reworded (approved) script made 5-direction.json "out of date", and `vedee run` redid direction, storyboard
// and art from scratch, throwing away hand mends (28/11/2026). `vedee resolve <project> direction`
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
const doneProject = ({ llm = "host" } = {}) => {
  const ws = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "vedee-resolve-dir-")), "ws");
  const env = { ...process.env, VEDEE_WORKSPACE: ws, VEDEE_LLM: llm === "fixtures" ? "fixtures" : "host" };
  if (llm === "fixtures") env.VEDEE_LLM_FIXTURES = FIX;
  else delete env.VEDEE_LLM_FIXTURES;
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
  write(path.join(dir, "6-storyboard.json"), { scenes: draft.scenes.map((s) => ({ id: s.id, type: s.type, beats: s.beats, props: JSON.parse(s.propsJson), ...(s.motion ? { motion: s.motion } : {}) })) });
  write(path.join(dir, "6-art-brief.json"), { art: draft.newArt });
  const pj = read(path.join(dir, "project.json"));
  for (const p of ["brief", "angle", "research", "verify", "script", "direction", "storyboard"]) pj.phases[p] = { status: "done" };
  pj.decisions = { ...(pj.decisions ?? {}), angle: "a1" };
  write(path.join(dir, "project.json"), pj);
  // A hand-mended direction: a provider that wrote it again would give the fixture's words back.
  const direction = read(path.join(dir, "5-direction.json"));
  write(path.join(dir, "5-direction.json"), { ...direction, concept: `${direction.concept} (sửa tay)` });
  assert.ok(vedee("lock", id).ok);
  return { vedee, id, dir, ws };
};
const reword = (dir) => {
  const script = read(path.join(dir, "4-script.json"));
  script.chapters[0].beats[0].text += " Thêm một chữ.";
  write(path.join(dir, "4-script.json"), script);
};
const phaseStatus = (dir, p) => read(path.join(dir, "project.json")).phases[p].status;

test("a reworded beat stops `vedee run` at the direction: it is not written again, and both ways are named", () => {
  const { vedee, id, dir } = doneProject({ llm: "fixtures" });
  reword(dir);
  const before = fs.readFileSync(path.join(dir, "5-direction.json"));
  const r = vedee("run", id);
  assert.match(r.out, new RegExp(`vedee resolve ${id} direction`));
  assert.match(r.out, new RegExp(`vedee redo ${id} direction`));
  assert.ok(fs.readFileSync(path.join(dir, "5-direction.json")).equals(before), "5-direction.json is byte for byte as it was");
  assert.notEqual(phaseStatus(dir, "direction"), "pending");
  // Writing it again is the person's choice: redo makes it pending, and only then would run write it.
  assert.ok(vedee("redo", id, "direction").ok);
  assert.equal(phaseStatus(dir, "direction"), "pending");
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

test("a storyboard that is out of date for another reason than the script is not marked done by resolve", () => {
  const { vedee, id, dir } = doneProject();
  reword(dir);
  // The direction's words change too (still a valid direction): the storyboard reads it, so it is stale for 5-direction.json as well.
  const direction = read(path.join(dir, "5-direction.json"));
  write(path.join(dir, "5-direction.json"), { ...direction, concept: `${direction.concept} (sửa nữa)` });
  const stored = (p) => read(path.join(dir, "project.lock.json")).phases[p];
  const storyboardBefore = stored("storyboard");
  const r = vedee("resolve", id, "direction");
  assert.ok(r.ok, r.out);
  assert.deepEqual(stored("storyboard"), storyboardBefore, "the storyboard's record is untouched");
  assert.notDeepEqual(stored("direction").inputs, undefined);
  assert.doesNotMatch(r.out, /storyboard kept/);
});

test("when the channel's editorial changed too, the direction is not made current by resolve", () => {
  const { vedee, id, dir, ws } = doneProject();
  reword(dir);
  const channelFile = path.join(ws, "channels", "test-channel", "channel.json");
  const channel = read(channelFile);
  write(channelFile, { ...channel, editorial: { ...channel.editorial, audience: `${channel.editorial.audience} (đổi)` } });
  const before = fs.readFileSync(path.join(dir, "project.lock.json"), "utf8");
  const r = vedee("resolve", id, "direction");
  assert.ok(!r.ok);
  assert.match(r.out, /channel\.laws/);
  assert.equal(fs.readFileSync(path.join(dir, "project.lock.json"), "utf8"), before, "the lock is untouched");
});
