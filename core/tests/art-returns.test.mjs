// Q7: an illustration is returned at most twice in a video. A fake director returns the same one every time. node --test.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { refusedOpen, takeReturns } from "../cli/returns.mjs";

test("the same illustration returned again and again goes back exactly twice; the third note sits in open", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-returns-"));
  let returns = 0;
  for (let round = 1; round <= 5; round++) {
    // rounds 1-2 stand for the art review, round 3 and later for the video review
    const { allowed } = takeReturns(dir, round === 1 ? { bowl: `still wrong ${round}`, cup: "once" } : { bowl: `still wrong ${round}` });
    returns += Object.keys(allowed).filter((n) => n === "bowl").length;
  }
  assert.equal(returns, 2);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, "work", "art-returns.json"), "utf8")), { bowl: 2, cup: 1 });
  const open = refusedOpen(dir);
  assert.equal(open.length, 3, "rounds 3, 4 and 5 were refused");
  assert.match(open[0].note, /still wrong 3/);
  assert.equal(open[0].id, "art/bowl");
});
