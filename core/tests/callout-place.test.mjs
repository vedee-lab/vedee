// #173 (d): the leader line of a callouts label passes through no part of the picture it does not point at, after the
// map's leaderOk (core/renderer/vietnam/labels.ts). callout-place.ts is transpiled here so the test checks the
// renderer's own code.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const ts = createRequire(path.join(ROOT, "package.json"))("typescript");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "vedee-callout-"));
const source = fs.readFileSync(path.join(ROOT, "core/renderer/callout-place.ts"), "utf8");
fs.writeFileSync(path.join(tmp, "callout-place.mjs"), ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText);
const { leaderOf, placeCallouts, segmentHitsBox } = await import(pathToFileURL(path.join(tmp, "callout-place.mjs")).href);

const box = (left, top, right, bottom) => ({ left, top, right, bottom });
const at = (p, c) => box(p.x - c.w / 2, p.y - c.h / 2, p.x + c.w / 2, p.y + c.h / 2);
const crosses = (place, chip, part, other) => {
  const l = leaderOf(at(place, chip), part);
  return segmentHitsBox(l.x1, l.y1, l.x2, l.y2, other);
};

// Two things side by side in one picture that fills the frame but for a strip on the right: the nearest free place for
// the left thing's label is on that strip, across the right thing.
const picture = box(100, 300, 800, 1150);
const left = box(450, 700, 550, 800);
const right = box(600, 650, 780, 850);
const chip = { w: 180, h: 60 };

test("the left thing's label has no line across the right thing", () => {
  const [p] = placeCallouts([chip], [left], picture, [], [{ x: 540, y: 200 }], [left, right]);
  assert.equal(crosses(p, chip, left, right), false, `label at ${p.x},${p.y}`);
});

test("the same holds when both things have a label, whichever comes first", () => {
  for (const order of [[left, right], [right, left]]) {
    const places = placeCallouts([chip, chip], order, picture, [], [{ x: 300, y: 200 }, { x: 700, y: 200 }], [left, right]);
    for (const [i, part] of order.entries()) {
      const other = order[1 - i];
      assert.equal(crosses(places[i], chip, part, other), false, `label ${i} at ${places[i].x},${places[i].y}`);
      // No line passes through the other label either.
      const l = leaderOf(at(places[i], chip), part);
      assert.equal(segmentHitsBox(l.x1, l.y1, l.x2, l.y2, at(places[1 - i], chip)), false);
    }
  }
});

test("a part that holds the label's own part may be crossed: the line has to", () => {
  const vat = box(300, 500, 780, 1100);
  const pin = box(500, 600, 560, 640);
  const [p] = placeCallouts([chip], [pin], box(300, 500, 780, 1100), [], [{ x: 540, y: 200 }], [vat, pin]);
  assert.ok(p.y < 500 || p.x < 300 || p.x > 780, `placed outside the vat, at ${p.x},${p.y}`);
});

test("with no place that keeps the line clear, the label still gets a place", () => {
  // The right thing walls the left one off from every free place but the strip on the right.
  const wall = box(560, 160, 800, 1180);
  const [p] = placeCallouts([chip], [left], box(100, 160, 800, 1180), [], [{ x: 540, y: 200 }], [left, wall]);
  assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
});

test("segmentHitsBox: through, beside, and touching a corner", () => {
  const b = box(0, 0, 10, 10);
  assert.equal(segmentHitsBox(-5, 5, 15, 5, b), true);
  assert.equal(segmentHitsBox(-5, 15, 15, 15, b), false);
  assert.equal(segmentHitsBox(-5, -5, -1, -1, b), false);
  assert.equal(segmentHitsBox(5, 5, 6, 6, b), true, "inside");
});
