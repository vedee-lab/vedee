/* global process */
// core/renderer/vfx.tsx, openingScale (visual-upgrade E1): the video's opening is not a still: the camera starts
// as close as a slow move ever gets and settles inside the first 1.5 s the hook is measured at (check "hook-first-frame").
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const require = createRequire(path.join(ROOT, "package.json"));
const { build } = require("esbuild");
const dir = path.join(ROOT, "node_modules", ".cache", "vedee-opening");
fs.mkdirSync(dir, { recursive: true });
const entry = path.join(dir, `entry-${process.pid}.ts`);
const out = path.join(dir, `opening-${process.pid}.mjs`);
fs.writeFileSync(entry, `export { openingScale, OPENING_FRAMES } from ${JSON.stringify(path.join(ROOT, "core/renderer/vfx.tsx"))};\nexport { CAMERA_SCALE } from ${JSON.stringify(path.join(ROOT, "core/renderer/camera.ts"))};\n`);
await build({ entryPoints: [entry], bundle: true, platform: "node", format: "esm", outfile: out, packages: "external", loader: { ".json": "json", ".png": "dataurl", ".ttf": "dataurl", ".svg": "text", ".wav": "dataurl" }, logLevel: "silent" });
const { openingScale, OPENING_FRAMES, CAMERA_SCALE } = await import(pathToFileURL(out).href);

test("the opening starts at the camera's reach, settles to 1 and never moves back", () => {
  assert.equal(openingScale(0), 1 + CAMERA_SCALE);
  assert.equal(openingScale(OPENING_FRAMES), 1);
  assert.equal(openingScale(OPENING_FRAMES + 100), 1);
  for (let f = 1; f <= OPENING_FRAMES; f++) assert.ok(openingScale(f) <= openingScale(f - 1));
});

test("the opening settles before the hook is measured (1.5 s) and moves within the first second", () => {
  assert.ok(OPENING_FRAMES <= 45);
  assert.ok(openingScale(0) - openingScale(30) > 0.001);
});
