/* global process */
// #173 (N4): the owner's notes reach the storyboard however its phase is run. `vedee storyboard <project> --note`
// saves a note in work/storyboard-notes.json, and `vedee storyboard` (not only `vedee run`) puts the saved notes in
// the ask, a first draft included.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { addStoryboardNotes, savedStoryboardNotes, saveStoryboardNotes } from "../cli/returns.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const FIX = path.join(ROOT, "core/pipeline/test-fixtures");

test("a note written for the storyboard is read back as it was written, Vietnamese included", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-sbnotes-"));
  const notes = ["ch1-s1: dùng tableau", "c02-s1: đập trứng → đánh → đổ vào chảo là một quy trình", "Cảnh mở đầu cần một con số đã xác nhận", "c03-s2: bỏ nhãn “nước mắm” thừa", "Giữ màu đỏ son cho tiêu đề chương ba"];
  assert.deepEqual(addStoryboardNotes(dir, notes.slice(0, 2)), notes.slice(0, 2));
  assert.deepEqual(addStoryboardNotes(dir, notes.slice(2)), notes, "a later note is added after the others");
  assert.deepEqual(savedStoryboardNotes(dir), notes);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, "work", "storyboard-notes.json"), "utf8")), notes, "the same file the director's notes use");
  assert.deepEqual(addStoryboardNotes(dir, ["  ", ""]), notes, "an empty note is not saved");
});

test("a note added after the storyboard was mended by hand sets the old notes aside", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-sbnotes-"));
  fs.writeFileSync(path.join(dir, "6-storyboard.json"), "{}");
  saveStoryboardNotes(dir, ["c01-s1: ghi chú của đạo diễn"]);
  fs.writeFileSync(path.join(dir, "6-storyboard.json"), '{"mended":true}');
  assert.deepEqual(addStoryboardNotes(dir, ["c01-s1: dùng tableau"]), ["c01-s1: dùng tableau"]);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, "work", "storyboard-notes-stale.json"), "utf8")), ["c01-s1: ghi chú của đạo diễn"]);
});

// The command line, with provider `host`: the storyboard's ask is written to work/asks and waits there.
const workspace = () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-sbnotes-cli-"));
  const ws = path.join(tmp, "ws");
  const env = { ...process.env, VEDEE_WORKSPACE: ws, VEDEE_LLM: "host" };
  delete env.VEDEE_LLM_FIXTURES;
  delete env.VEDEE_LOCK_TOKEN;
  const vedee = (...args) => spawnSync(process.execPath, [path.join(ROOT, "core/cli/vedee.mjs"), ...args], { cwd: ROOT, encoding: "utf8", env });
  assert.equal(vedee("init", ws, "--channel", "test-channel", "--name", "Kênh thử").status, 0);
  assert.equal(vedee("new", "thử nghiệm").status, 0);
  const id = fs.readdirSync(path.join(ws, "projects"))[0];
  const dir = path.join(ws, "projects", id);
  const ready = () => {
    for (const [file, name] of [["1-brief.json", "brief"], ["2-angles.json", "angle"], ["3-research.json", "research"], ["3-verification.json", "verification"], ["4-script.json", "script"], ["5-direction.json", "direction"]]) fs.copyFileSync(path.join(FIX, `${name}.json`), path.join(dir, file));
    const pj = JSON.parse(fs.readFileSync(path.join(dir, "project.json"), "utf8"));
    for (const p of ["brief", "angle", "research", "verify", "script", "direction", "voice"]) pj.phases[p] = { status: "done" };
    pj.decisions = { ...(pj.decisions ?? {}), angle: "a1" };
    fs.writeFileSync(path.join(dir, "project.json"), JSON.stringify(pj, null, 2));
  };
  const asked = () => {
    const asks = path.join(dir, "work", "asks");
    return (fs.existsSync(asks) ? fs.readdirSync(asks).filter((x) => x.startsWith("storyboard-")) : []).map((x) => JSON.parse(fs.readFileSync(path.join(asks, x), "utf8")));
  };
  return { vedee, id, dir, ready, asked };
};

test("vedee storyboard puts the saved notes in the ask of a first storyboard", () => {
  const { vedee, id, dir, ready, asked } = workspace();
  ready();
  fs.mkdirSync(path.join(dir, "work"), { recursive: true });
  fs.writeFileSync(path.join(dir, "work", "storyboard-notes.json"), JSON.stringify(["ch1-s1: dùng tableau"]));
  vedee("storyboard", id);
  const [ask] = asked();
  assert.ok(ask, "the storyboard was asked");
  assert.ok(ask.user.includes("- ch1-s1: dùng tableau"), "the saved note is in the ask");
  assert.match(ask.user, /Notes for this storyboard/);
});

test("vedee storyboard --note saves the note, and before the direction is done only saves it", () => {
  const { vedee, id, dir, ready, asked } = workspace();
  const early = vedee("storyboard", id, "--note", "ch1-s1: dùng tableau");
  assert.equal(early.status, 0, early.stderr);
  assert.deepEqual(savedStoryboardNotes(dir), ["ch1-s1: dùng tableau"]);
  assert.deepEqual(asked(), [], "nothing is asked before the direction is done");
  ready();
  vedee("storyboard", id, "--note", "c02-s1: đổ bột vào chảo là một bước riêng");
  const [ask] = asked();
  assert.ok(ask.user.includes("- ch1-s1: dùng tableau") && ask.user.includes("- c02-s1: đổ bột vào chảo là một bước riêng"), "both notes are in the ask");
});

test("vedee run puts notes saved before there is a storyboard in its first draft", () => {
  const { vedee, id, dir, ready, asked } = workspace();
  ready();
  addStoryboardNotes(dir, ["ch1-s1: dùng tableau"]);
  vedee("run", id);
  const [ask] = asked();
  assert.ok(ask, "the storyboard was asked");
  assert.ok(ask.user.includes("- ch1-s1: dùng tableau"));
});
