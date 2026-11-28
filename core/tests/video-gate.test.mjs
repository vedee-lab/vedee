/* global process */
// The video gate (Q5, D6): the owner approves only a video the director accepted. Cà phê trứng was approved with 3
// blockers open and bánh mì reached the gate with 4 (27/11/2026); `vedee approve <project> video` now refuses that,
// unless --force comes with a reason, which the lock keeps.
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

/** A project waiting at the video gate after the director watched its video, with these notes still open. */
const atVideoGate = (open, { reviewed = true } = {}) => {
  const ws = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-gate-"));
  const vedee = (...args) => {
    const r = spawnSync(process.execPath, [path.join(ROOT, "core/cli/vedee.mjs"), ...args], { cwd: ROOT, env: { ...process.env, VEDEE_WORKSPACE: ws }, encoding: "utf8" });
    return { ok: r.status === 0, out: `${r.stdout}${r.stderr}` };
  };
  assert.ok(vedee("init", ws).ok);
  assert.ok(vedee("new", "thử cổng").ok);
  const id = fs.readdirSync(path.join(ws, "projects"))[0];
  const dir = path.join(ws, "projects", id);
  const projectFile = path.join(dir, "project.json");
  const project = read(projectFile);
  for (const p of ["render", "review"]) project.phases[p].status = "done";
  write(projectFile, project);
  fs.writeFileSync(path.join(dir, "out", `${id}.mp4`), "the rendered video");
  write(path.join(dir, "review.json"), { rounds: [{ summary: "s", scenes: open, cover: "c" }], open, cover: "c" });
  if (reviewed) assert.ok(vedee("lock", id).ok);
  write(projectFile, { ...read(projectFile), phases: { ...read(projectFile).phases, review: { status: "awaiting_approval" } } });
  const lockFile = path.join(dir, "project.lock.json");
  const approval = () => (fs.existsSync(lockFile) ? read(lockFile).approvals?.video : undefined);
  return { vedee, id, dir, approval };
};
const blocker = { id: "c02-s1", ok: false, severity: "blocker", fix: "storyboard", note: "nhãn không có hình" };
const minor = { id: "c05-s1", ok: false, severity: "minor", fix: "storyboard", note: "tiêu đề thiếu chữ" };

test("a video the director accepted is approved; minor notes do not hold it", () => {
  const { vedee, id, approval } = atVideoGate([minor]);
  const r = vedee("approve", id, "video");
  assert.ok(r.ok, r.out);
  assert.ok(approval());
  assert.equal(approval().forced, undefined);
});

test("open blockers refuse the gate, and nothing is recorded", () => {
  const { vedee, id, approval } = atVideoGate([blocker, minor]);
  const r = vedee("approve", id, "video");
  assert.ok(!r.ok);
  assert.match(r.out, /còn 1 lỗi chặn: c02-s1/);
  assert.equal(approval(), undefined);
});

test("--force without a reason is refused too", () => {
  const { vedee, id, approval } = atVideoGate([blocker]);
  assert.ok(!vedee("approve", id, "video", "--force").ok);
  assert.ok(!vedee("approve", id, "video", "--force", "--reason", "  ").ok);
  assert.equal(approval(), undefined);
});

test("--force with a reason approves, and the lock keeps the reason and what was overridden", () => {
  const { vedee, id, dir, approval } = atVideoGate([blocker]);
  const r = vedee("approve", id, "video", "--force", "--reason", "chủ kênh chấp nhận nhãn này");
  assert.ok(r.ok, r.out);
  assert.equal(approval().forced.reason, "chủ kênh chấp nhận nhãn này");
  assert.match(approval().forced.problems.join(), /c02-s1/);
  assert.match(read(path.join(dir, "project.json")).phases.review.note, /chủ kênh chấp nhận nhãn này/);
});

test("a render newer than the director's viewing is refused: the director has not seen it", () => {
  const { vedee, id, dir, approval } = atVideoGate([]);
  fs.writeFileSync(path.join(dir, "out", `${id}.mp4`), "rendered again after the review");
  const r = vedee("approve", id, "video");
  assert.ok(!r.ok);
  assert.match(r.out, /bản render cũ hơn/);
  assert.equal(approval(), undefined);
});

test("a video the director never watched is refused", () => {
  const { vedee, id, approval } = atVideoGate([], { reviewed: false });
  const r = vedee("approve", id, "video");
  assert.ok(!r.ok);
  assert.match(r.out, /chưa xem video này/);
  assert.equal(approval(), undefined);
});
