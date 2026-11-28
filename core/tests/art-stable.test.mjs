// P-ART-STABLE: a picture the director accepted and that has not been drawn again is not returned on a later look unless
// the director calls it a blocker (P1 cơm tấm, 28/11: two accepted pictures were returned, one against its last note).
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { reviewArtRounds } from "../cli/returns.mjs";

const project = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-stable-"));
  fs.mkdirSync(path.join(dir, "art"));
  fs.mkdirSync(path.join(dir, "work"));
  fs.writeFileSync(path.join(dir, "art", "grain.svg"), "<svg>one</svg>");
  return dir;
};
const item = (extra) => ({ name: "grain", ok: true, severity: "none", note: "", ...extra });
const readJson = (dir, f) => JSON.parse(fs.readFileSync(path.join(dir, "work", f), "utf8"));
const run = (dir, items, redrawn = []) =>
  reviewArtRounds({ dir, review: async () => ({ summary: "s", items }), redraw: async (notes) => (redrawn.push(notes), true), rounds: 1 });

test("an accepted picture, looked at again and not drawn again, is not returned for a flaw that is not a blocker", async () => {
  const dir = project();
  await run(dir, [item()]);
  assert.ok(readJson(dir, "art-accepted.json").grain, "the accepted picture is recorded with its hash");
  const redrawn = [];
  await run(dir, [item({ ok: false, severity: "minor", note: "now the grain looks too round" })], redrawn);
  assert.deepEqual(redrawn, [], "nothing was sent back");
  assert.equal(fs.existsSync(path.join(dir, "work", "art-returns.json")), false, "and no return was counted");
});

test("a blocker is still returned, even for an accepted picture", async () => {
  const dir = project();
  await run(dir, [item()]);
  const redrawn = [];
  await run(dir, [item({ ok: false, severity: "blocker", note: "it is cut off" })], redrawn);
  assert.deepEqual(redrawn, [{ grain: "it is cut off" }]);
  assert.equal(readJson(dir, "art-returns.json").grain, 1);
});

test("a picture drawn again is looked at again: its new file is not the accepted one", async () => {
  const dir = project();
  await run(dir, [item()]);
  fs.writeFileSync(path.join(dir, "art", "grain.svg"), "<svg>two</svg>");
  const redrawn = [];
  await run(dir, [item({ ok: false, severity: "minor", note: "the redraw lost the shading" })], redrawn);
  assert.deepEqual(redrawn, [{ grain: "the redraw lost the shading" }]);
});

test("a verdict that contradicts itself (not ok, with a note, but severity none) is not taken for a minor flaw", async () => {
  const dir = project();
  await run(dir, [item()]);
  const redrawn = [];
  await run(dir, [item({ ok: false, severity: "none", note: "the grain is wrong" })], redrawn);
  assert.deepEqual(redrawn, [{ grain: "the grain is wrong" }]);
});

test("a picture never accepted is returned as before, and so is a verdict with no severity", async () => {
  const dir = project();
  const redrawn = [];
  await run(dir, [item({ ok: false, severity: "minor", note: "wrong colour" })], redrawn);
  assert.equal(redrawn.length, 1, "never accepted, so returned");
  const dir2 = project();
  await run(dir2, [item()]);
  const again = [];
  await run(dir2, [{ name: "grain", ok: false, note: "an older answer has no severity" }], again);
  assert.equal(again.length, 1, "no severity: returned as before");
});
