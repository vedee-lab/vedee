// core/kinds.json (brief P8, docs/contracts-plan.md 3.8, ADR 0009 B1): the kinds of asset, with the fixed texts of the
// backdrop and the tile moved out of the code byte for byte (the X3 pins in fingerprints.test.mjs prove the bytes).
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { BACKDROP_PREFIX, BACKDROP_VIEWBOX } from "../pipeline/phases.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const { kinds } = JSON.parse(fs.readFileSync(path.join(ROOT, "core/kinds.json"), "utf8"));
const placeholders = (text) => [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]))].sort();

test("kinds.json holds the kinds of §3.8, and no others", () => {
  assert.deepEqual(Object.keys(kinds).sort(), ["backdrop", "background-tile", "container-back", "container-front", "morph-silhouette", "music", "sfx", "subject"]);
});

test("the canvas of each picture kind is the one of §3.8", () => {
  const canvas = (k) => kinds[k].canvas.viewBox;
  assert.equal(canvas("subject"), "0 0 400 400");
  assert.equal(canvas("backdrop"), "0 0 1080 1920");
  assert.equal(kinds.backdrop.canvas.aspect, "tall");
  for (const k of ["background-tile", "morph-silhouette", "container-back", "container-front"]) assert.equal(canvas(k), "0 0 400 400");
});

test("the code takes the backdrop's prefix and canvas from the kind, not from its own constants", () => {
  assert.equal(BACKDROP_PREFIX, kinds.backdrop.namePrefix);
  assert.equal(BACKDROP_VIEWBOX, kinds.backdrop.canvas.viewBox);
  assert.equal(kinds["background-tile"].name, "background-tile");
});

test("the fixed texts name exactly the words and colours the art phase fills in", () => {
  assert.deepEqual(placeholders(kinds.backdrop.description), ["description", "ink", "paper", "paperDark", "red", "tan"]);
  assert.deepEqual(placeholders(kinds["background-tile"].description), ["paperDark", "texture"]);
  assert.match(kinds.backdrop.description, /^BACKDROP, not an object: scenery filling a tall frame, viewBox "0 0 1080 1920" \(not the usual 400×400\)\. \{description\} It sits behind/);
  assert.match(kinds["background-tile"].description, /^BACKGROUND PATTERN TILE, not an object\. \{texture\} It must tile seamlessly/);
});

test("the morph silhouette's order text is the kind's, and a kind that is not a picture has no canvas", () => {
  assert.match(kinds["morph-silhouette"].usedIn, /^morph silhouette: exactly ONE <path> element/);
  for (const k of ["music", "sfx"]) assert.equal("canvas" in kinds[k], false);
});
