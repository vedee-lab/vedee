// The public API a channel's or project's scene imports (@vedee/core = core/renderer/kit.ts): what the P1 tableau
// needs (docs/archive/kit-audit.md) is exported, and the numbers it hands out agree with the checks that judge a scene.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { EDGE } from "../pipeline/layout.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const kit = fs.readFileSync(path.join(ROOT, "core/renderer/kit.ts"), "utf8");
const frame = fs.readFileSync(path.join(ROOT, "core/renderer/frame.ts"), "utf8");

test("the kit exports what a project's scene needs (kit audit, 28/11/2026)", () => {
  for (const name of ["seedOf", "glide", "feelOf", "Feel", "fitOneLine", "fitLines", "useFontReady", "FRAME", "SAFE_AREA", "TEXT_EDGE", "textHalo", "SceneSlot", "SWord", "LayoutBox"])
    assert.match(kit, new RegExp(`\\b${name}\\b`), name);
});

test("the kit's text edge is the layout check's", () => {
  assert.equal(Number(frame.match(/TEXT_EDGE = (\d+)/)[1]), EDGE);
});
