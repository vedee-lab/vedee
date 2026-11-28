// Q7: an illustration is returned at most twice in a video. A fake director returns the same one every time. node --test.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { refusedOpen, reviewArtRounds, takeReturns } from "../cli/returns.mjs";

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "vedee-returns-"));
const counts = (dir) => JSON.parse(fs.readFileSync(path.join(dir, "work", "art-returns.json"), "utf8"));

test("a fake director returns the same illustration at the art review and again at the video review: back exactly twice, the third note is open", async () => {
  const dir = tmp();
  const sent = [];
  const director = async () => ({ summary: "(giả lập) chưa đạt", items: [{ name: "bowl", ok: false, note: "bát vẫn méo" }, { name: "cup", ok: true, note: "" }] });
  // The art review: two rounds, always the same item.
  assert.equal(await reviewArtRounds({ dir, review: director, redraw: async (notes) => (sent.push(notes), true) }), true);
  assert.deepEqual(sent, [{ bowl: "bát vẫn méo" }, { bowl: "bát vẫn méo" }]);
  assert.deepEqual(counts(dir), { bowl: 2 });
  assert.deepEqual(refusedOpen(dir), [], "nothing refused yet");
  // A third look at the illustrations is refused, as a minor note that does not fail the review.
  assert.equal(await reviewArtRounds({ dir, review: director, redraw: async () => assert.fail("not returned a third time") }), true);
  assert.equal(refusedOpen(dir).filter((x) => x.severity === "blocker").length, 0);
  fs.rmSync(path.join(dir, "work", "art-open.json"));
  // The video review wants it back once more.
  const { allowed, refused } = takeReturns(dir, { bowl: "bát vẫn méo ở cảnh 3" }, { bowl: "blocker" });
  assert.deepEqual(allowed, {});
  assert.deepEqual(refused, { bowl: "bát vẫn méo ở cảnh 3" });
  assert.equal(sent.length, 2, "never returned a third time");
  const open = refusedOpen(dir);
  assert.equal(open.length, 1);
  assert.equal(open[0].id, "art/bowl");
  assert.match(open[0].note, /cảnh 3/);
});

test("with the returns used up at the video review, the art review stops at once and leaves the note open", async () => {
  const dir = tmp();
  takeReturns(dir, { bowl: "a" });
  takeReturns(dir, { bowl: "b" });
  const sent = [];
  const ok = await reviewArtRounds({ dir, review: async () => ({ summary: "s", items: [{ name: "bowl", ok: false, note: "c" }] }), redraw: async (n) => (sent.push(n), true) });
  assert.equal(ok, true);
  assert.deepEqual(sent, []);
  assert.equal(refusedOpen(dir).length, 1);
});

test("a refused note keeps its severity: a video-review blocker stays a blocker (it holds the video gate), a minor stays minor, and an art-review refusal (none given) is minor", () => {
  const dir = tmp();
  takeReturns(dir, { a: "1", b: "1", c: "1" });
  takeReturns(dir, { a: "2", b: "2", c: "2" });
  takeReturns(dir, { a: "3", b: "3", c: "3" }, { a: "blocker", b: "minor" });
  const bySev = Object.fromEntries(refusedOpen(dir).map((o) => [o.id, o.severity]));
  assert.deepEqual(bySev, { "art/a": "blocker", "art/b": "minor", "art/c": "minor" });
  // videoGateProblems reads review.json `open` for severity "blocker"
  assert.deepEqual(refusedOpen(dir).filter((x) => x.severity === "blocker").map((x) => x.id), ["art/a"]);
});
