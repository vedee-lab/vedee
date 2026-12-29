/* global process */
// N4: the director's saved notes were applied again on the next run even when a person had mended 6-storyboard.json
// by hand in the meantime, rewriting the mended scenes (found on the old videos, lane C). Notes now travel with a
// fingerprint of the storyboard they were about; a mended storyboard is held to the checks and kept.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { saveStoryboardNotes, storyboardHandMended } from "../cli/returns.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const FIX = path.join(ROOT, "core/pipeline/test-fixtures");
const fixture = (n) => JSON.parse(fs.readFileSync(path.join(FIX, `${n}.json`), "utf8"));
const read = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const write = (p, v) => fs.writeFileSync(p, JSON.stringify(v, null, 2));

/** A project whose storyboard failed to apply the director's notes; the notes are saved the way the review saves them. */
const failedProject = () => {
  const ws = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "vedee-hand-mend-")), "ws");
  const env = { ...process.env, VEDEE_WORKSPACE: ws, VEDEE_LLM: "host" };
  delete env.VEDEE_LLM_FIXTURES;
  delete env.VEDEE_LOCK_TOKEN;
  const vedee = (...args) => spawnSync(process.execPath, [path.join(ROOT, "core/cli/vedee.mjs"), ...args], { cwd: ROOT, encoding: "utf8", env });
  assert.equal(vedee("init", ws, "--channel", "test-channel", "--name", "Kênh thử").status, 0);
  assert.equal(vedee("new", "thử nghiệm").status, 0);
  const id = fs.readdirSync(path.join(ws, "projects"))[0];
  const dir = path.join(ws, "projects", id);
  for (const [file, name] of [["1-brief.json", "brief"], ["2-angles.json", "angle"], ["3-research.json", "research"], ["3-verification.json", "verification"], ["4-script.json", "script"], ["5-direction.json", "direction"]]) fs.copyFileSync(path.join(FIX, `${name}.json`), path.join(dir, file));
  const pj = read(path.join(dir, "project.json"));
  for (const p of ["brief", "angle", "research", "verify", "script", "direction", "voice"]) pj.phases[p] = { status: "done" };
  pj.phases.storyboard = { status: "failed", note: "the scene designer could not apply the director's notes" };
  pj.decisions = { ...(pj.decisions ?? {}), angle: "a1" };
  write(path.join(dir, "project.json"), pj);
  const draft = fixture("storyboard");
  write(path.join(dir, "6-storyboard.json"), { scenes: draft.scenes.map((s) => ({ id: s.id, type: s.type, beats: s.beats, props: JSON.parse(s.propsJson), ...(s.motion ? { motion: s.motion } : {}) })) });
  write(path.join(dir, "6-art-brief.json"), { art: draft.newArt });
  const note = `${draft.scenes[0].id}: change the chip`;
  saveStoryboardNotes(dir, [note]);
  const askedStoryboard = () => {
    const asks = path.join(dir, "work", "asks");
    return (fs.existsSync(asks) ? fs.readdirSync(asks).filter((x) => x.startsWith("storyboard-")) : []).map((x) => read(path.join(asks, x)));
  };
  return { vedee, id, dir, note, askedStoryboard };
};

test("a storyboard mended by hand after the notes were saved is kept: run applies nothing over it", () => {
  const { vedee, id, dir, askedStoryboard } = failedProject();
  assert.equal(storyboardHandMended(dir), false, "right after saving, nothing is mended");
  const sb = read(path.join(dir, "6-storyboard.json"));
  fs.writeFileSync(path.join(dir, "6-storyboard.json"), JSON.stringify(sb)); // a person's save: same scenes, other bytes
  assert.equal(storyboardHandMended(dir), true);
  const before = fs.readFileSync(path.join(dir, "6-storyboard.json"));
  const r = vedee("run", id);
  assert.match(`${r.stdout}${r.stderr}`, /mended by hand after the director's notes were saved: kept as it is/);
  assert.ok(fs.readFileSync(path.join(dir, "6-storyboard.json")).equals(before), "6-storyboard.json is byte for byte as the person left it");
  assert.equal(askedStoryboard().length, 0, "the scene designer was not asked");
  assert.equal(read(path.join(dir, "project.json")).phases.storyboard.status, "done");
  assert.ok(fs.existsSync(path.join(dir, "work", "storyboard-notes-stale.json")), "the notes are kept for reading");
  assert.equal(fs.existsSync(path.join(dir, "work", "storyboard-notes.json")), false);
});

test("a mended storyboard that breaks the checks stops the run: nothing is rewritten, the notes stay, and resolve/redo are named", () => {
  const { vedee, id, dir, askedStoryboard } = failedProject();
  const sb = read(path.join(dir, "6-storyboard.json"));
  write(path.join(dir, "6-storyboard.json"), { scenes: [{ ...sb.scenes[0], beats: ["no-such-beat"] }, ...sb.scenes.slice(1)] });
  const before = fs.readFileSync(path.join(dir, "6-storyboard.json"));
  const r = vedee("run", id);
  const out = `${r.stdout}${r.stderr}`;
  assert.match(out, /still has \d+ problem/);
  assert.match(out, new RegExp(`vedee resolve ${id} storyboard`));
  assert.match(out, new RegExp(`vedee redo ${id} storyboard`));
  assert.ok(fs.readFileSync(path.join(dir, "6-storyboard.json")).equals(before));
  assert.equal(askedStoryboard().length, 0);
  assert.ok(fs.existsSync(path.join(dir, "work", "storyboard-notes.json")), "the notes stay while the storyboard is not right");
  assert.notEqual(read(path.join(dir, "project.json")).phases.storyboard.status, "done");
});

test("a storyboard nobody touched still gets its notes applied, and a second run (an interrupted apply) asks only once", () => {
  const { vedee, id, note, askedStoryboard } = failedProject();
  vedee("run", id);
  const first = askedStoryboard();
  assert.equal(first.length, 1);
  assert.ok(first[0].user.includes(note), "the saved note is in the ask");
  vedee("run", id); // the first apply never finished (the host has not answered): the same ask waits, no second one
  assert.equal(askedStoryboard().length, 1);
});
