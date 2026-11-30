/* global process */
// core/renderer/svg-parts.ts: the box of a tagged part of an illustration, worked out from its SVG data alone
// (29/11/2026: labels far from the parts they named). Run on node with jsdom standing in for the DOMParser the renderer's browser has.
import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(path.join(ROOT, "package.json"));
const { build } = require("esbuild");
const { JSDOM } = require("jsdom");
globalThis.DOMParser = new JSDOM("").window.DOMParser;

const out = path.join(ROOT, "node_modules", ".cache", "vedee-svg-parts", `svg-parts-${process.pid}.mjs`);
await build({ entryPoints: [path.join(ROOT, "core/renderer/svg-parts.ts")], bundle: true, platform: "node", format: "esm", outfile: out, logLevel: "silent" });
const { partBoxesOf } = await import(pathToFileURL(out).href);

const VB = "0 0 400 400";
const box = (inner, name = "p") => partBoxesOf(VB, inner)?.parts[name] ?? null;
const near = (got, want) => {
  assert.ok(got, "a box");
  for (const k of ["left", "top", "right", "bottom"]) assert.ok(Math.abs(got[k] - want[k]) < 1e-6, `${k}: ${got[k]} is not ${want[k]}`);
};
// The drawing is centred on its origin: a point (x, y) of the 400×400 box is (x - 200, y - 200).

test("a plain rect", () => {
  near(box('<rect data-part="p" x="100" y="100" width="50" height="40"/>'), { left: -100, top: -100, right: -50, bottom: -60 });
});

test("rotate(90 cx cy) turns a rect about its own centre", () => {
  near(box('<rect data-part="p" x="150" y="190" width="100" height="20" transform="rotate(90 200 200)"/>'), { left: -10, top: -50, right: 10, bottom: 50 });
});

test("matrix, and translate with scale nested", () => {
  near(box('<rect data-part="p" x="0" y="0" width="10" height="10" transform="matrix(2 0 0 2 10 20)"/>'), { left: -190, top: -180, right: -170, bottom: -160 });
  near(box('<g transform="translate(10 10)"><g data-part="p" transform="scale(2)"><rect x="0" y="0" width="10" height="10"/></g></g>'), { left: -190, top: -190, right: -170, bottom: -170 });
});

test("scale(-1 1) mirrors, and the box stays ordered", () => {
  near(box('<rect data-part="p" x="-150" y="0" width="50" height="10" transform="scale(-1 1)"/>'), { left: -100, top: -200, right: -50, bottom: -190 });
});

test("a rotated ellipse", () => {
  near(box('<ellipse data-part="p" cx="200" cy="200" rx="50" ry="10" transform="rotate(90 200 200)"/>'), { left: -10, top: -50, right: 10, bottom: 50 });
});

test("a part's box is that of all the shapes inside it", () => {
  near(box('<g data-part="p"><rect x="0" y="0" width="10" height="10"/><circle cx="300" cy="300" r="10"/></g>'), { left: -200, top: -200, right: 110, bottom: 110 });
});

test("what cannot be worked out exactly is left out, never guessed", () => {
  assert.equal(partBoxesOf(VB, '<rect data-part="p" x="0" y="0" width="10" height="10" transform="skewX(20)"/>'), null);
  assert.equal(partBoxesOf(VB, '<rect data-part="p" x="0" y="0" width="10" height="10" transform="foo(1)"/>'), null);
  assert.equal(partBoxesOf(VB, '<rect data-part="p" x="0" y="0" width="10px" height="10"/>'), null);
  assert.equal(partBoxesOf(VB, '<g data-part="p"/>'), null);
  assert.equal(partBoxesOf(VB, '<g data-part="p"><use x="1"/></g>'), null);
  assert.equal(partBoxesOf(VB, `<rect x="0" y="0" width="10" height="10"/>`), null);
});

test("a part left out does not take the others with it", () => {
  const r = partBoxesOf(VB, '<rect data-part="a" x="0" y="0" width="10" height="10" transform="skewX(20)"/><rect data-part="b" x="0" y="0" width="10" height="10"/>');
  assert.deepEqual(Object.keys(r.parts), ["b"]);
});

test("single-quoted tags are read too", () => {
  near(box("<rect data-part='p' x='100' y='100' width='50' height='40'/>"), { left: -100, top: -100, right: -50, bottom: -60 });
});
